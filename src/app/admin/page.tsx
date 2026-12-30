"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Bell,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  Info,
  LayoutDashboard,
  Lock,
  LogOut,
  MessageSquare,
  MonitorPlay,
  MoreVertical,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
  Trash2,
  User,
  X,
} from "lucide-react";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { useQueueStream } from "@/hooks/useQueueStream";
import {
  formatClinicTime,
  getInternetClientNow,
  getLocalDateIso,
  getLocalMonthPrefix,
  syncClientClockFromServer,
} from "@/lib/dateUtils";
import { deriveDoctorPrefix, pickNextAlphabetPrefix, pickUniqueDoctorPrefix } from "@/lib/utils";
import { authClient, signIn, signOut, useSession } from "@/lib/auth-client";
import { AdminOverviewTab } from "@/components/portal/AdminOverviewTab";
import { ConnectionStatusPill } from "@/components/portal/ConnectionStatusPill";
import { PortalToast } from "@/components/portal/PortalToast";
import { StaffAvatar } from "@/components/portal/StaffAvatar";
import type { DoctorStatus, Token } from "@/lib/types";
import {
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

type AdminTab = "overview" | "settings" | "reports" | "display" | "system";
type ReportMode = "daily" | "monthly" | "custom";

function ScaledTvPreview() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.65);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) {
        setScale(Math.min(w / 1280, h / 720));
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[calc(100dvh-210px)] min-h-[340px] flex items-center justify-center rounded-[20px] overflow-hidden border border-[#DCEAF7] bg-[#F2F7FD] shadow-[0_12px_30px_rgba(23,54,93,0.08)]"
    >
      <div
        style={{
          width: Math.round(1280 * scale),
          height: Math.round(720 * scale),
        }}
        className="relative shrink-0 overflow-hidden"
      >
        <iframe
          src="/display"
          title="Live TV Display Preview"
          scrolling="no"
          style={{
            width: 1280,
            height: 720,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
          className="border-0 block"
        />
      </div>
    </div>
  );
}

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
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [localDoctorMeta, setLocalDoctorMeta] = useState<PortalDoctorAccount[]>(DEFAULT_PORTAL_DOCTORS);
  const [staffEmailsByDoctorId, setStaffEmailsByDoctorId] = useState<Record<string, string>>({});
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
          username: staffEmailsByDoctorId[d.id] || meta?.username || `${d.id}@medcueq.com`,
          password: meta?.password || "",
          prefix: `${deriveDoctorPrefix(d.name, d.prefix)}-`,
          avatarUrl: d.avatarUrl ?? meta?.avatarUrl ?? null,
          status: d.status,
          attendedCount: d.completedToday ?? 0,
        };
      });
    }
    return localDoctorMeta;
  }, [isLiveBackend, snapshot, localDoctorMeta, staffEmailsByDoctorId]);
  const [bookingStatus, setBookingStatus] = useState<ClinicBookingStatus>(
    DEFAULT_CLINIC_BOOKING_STATUS
  );
  const selectedClinic = {
    name: bookingStatus.clinicName || "Apollo City OPD",
    location: bookingStatus.clinicLocation || "Chennai",
  };

  // Reports Tab State
  const [reportMode, setReportMode] = useState<ReportMode>("daily");
  const [reportDoctorFilter, setReportDoctorFilter] = useState<string>("all");
  const [reportSearch, setReportSearch] = useState("");
  const [reportSorting, setReportSorting] = useState<SortingState>([]);
  const [reportDoctorMenuOpen, setReportDoctorMenuOpen] = useState(false);
  const [mobileReportDoctorMenuOpen, setMobileReportDoctorMenuOpen] = useState(false);
  const [fromDate, setFromDate] = useState(() => getLocalDateIso());
  const [toDate, setToDate] = useState(() => getLocalDateIso());

  // Add Doctor Modal State
  const [addDoctorOpen, setAddDoctorOpen] = useState(false);
  const [newDocName, setNewDocName] = useState("");
  const [newDocRole, setNewDocRole] = useState("");
  const [newDocDepartmentId, setNewDocDepartmentId] = useState("");
  const [newDocCabin, setNewDocCabin] = useState("Cabin 4");
  const [newDocPrefix, setNewDocPrefix] = useState("");
  const [newDocUsername, setNewDocUsername] = useState("");
  const [newDocPassword, setNewDocPassword] = useState("");
  const [addDocError, setAddDocError] = useState<string | null>(null);
  const [addDocSubmitting, setAddDocSubmitting] = useState(false);

  // Add Department Modal State
  const [addDeptOpen, setAddDeptOpen] = useState(false);
  const [newDeptName, setNewDeptName] = useState("");
  const [newDeptCode, setNewDeptCode] = useState("");
  const [newDeptFloor, setNewDeptFloor] = useState("Ground Floor");
  const [addDeptError, setAddDeptError] = useState<string | null>(null);
  const [addDeptSubmitting, setAddDeptSubmitting] = useState(false);

  // Add Cabin Modal State
  const [addCabinOpen, setAddCabinOpen] = useState(false);
  const [addCabinTarget, setAddCabinTarget] = useState<"add" | "edit">("add");
  const [newCabinName, setNewCabinName] = useState("");
  const [addCabinError, setAddCabinError] = useState<string | null>(null);

  // Remove Doctor & Reset Queue Confirmations
  const [deleteTargetDoc, setDeleteTargetDoc] = useState<PortalDoctorAccount | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletingDoc, setDeletingDoc] = useState(false);
  const [resetQueueConfirmOpen, setResetQueueConfirmOpen] = useState(false);
  const [resettingQueue, setResettingQueue] = useState(false);

  // Other Modals / Popovers
  const [modalDeptOpen, setModalDeptOpen] = useState(false);
  const [modalCabinOpen, setModalCabinOpen] = useState(false);
  const [modalNewCabin, setModalNewCabin] = useState("");
  const [extraCabins, setExtraCabins] = useState<string[]>([]);

  // Edit Doctor Modal State
  const [editingDoc, setEditingDoc] = useState<PortalDoctorAccount | null>(null);
  const [editDocName, setEditDocName] = useState("");
  const [editDocRole, setEditDocRole] = useState("");
  const [editDocDeptId, setEditDocDeptId] = useState("");
  const [editDocCabin, setEditDocCabin] = useState("");
  const [editDocPrefix, setEditDocPrefix] = useState("");
  const [editDocDeptOpen, setEditDocDeptOpen] = useState(false);
  const [editDocCabinOpen, setEditDocCabinOpen] = useState(false);
  const [editDocNewCabin, setEditDocNewCabin] = useState("");
  const [editDocError, setEditDocError] = useState<string | null>(null);
  const [editDocSaving, setEditDocSaving] = useState(false);
  const [resetModalDoc, setResetModalDoc] = useState<PortalDoctorAccount | null>(null);
  const [newResetPassword, setNewResetPassword] = useState("");
  const [liveNow, setLiveNow] = useState<Date | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const { data: session, isPending: sessionPending } = useSession();

  useEffect(() => {
    setLiveNow(getInternetClientNow());
    const id = window.setInterval(() => setLiveNow(getInternetClientNow()), 1000);
    return () => window.clearInterval(id);
  }, []);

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
    setLiveNow(getInternetClientNow());
  }, [snapshot?.updatedAt]);

  useEffect(() => {
    const role = (session?.user as { role?: string } | undefined)?.role;
    setAuthenticated(Boolean(session?.user && role === "admin"));
  }, [session]);

  // Re-verify active cookie when switching back to this tab (in case another portal signed in)
  useEffect(() => {
    const verifyActiveAdminSession = async () => {
      try {
        const res = await fetch("/api/auth/get-session", { cache: "no-store" });
        const data = res.ok ? await res.json().catch(() => null) : null;
        const role = (data?.user as { role?: string } | undefined)?.role;
        const stillAdmin = Boolean(data?.user && role === "admin");
        setAuthenticated((prev) => {
          if (prev && !stillAdmin) {
            setDeleteTargetDoc(null);
            setLoginError(
              "Another tab signed in with a non-admin account. Sign back in as Admin."
            );
          }
          return stillAdmin;
        });
      } catch {
        // Ignore transient network errors
      }
    };
    const onFocus = () => {
      void verifyActiveAdminSession();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void verifyActiveAdminSession();
      }
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const loadStaffAccounts = async () => {
    try {
      const res = await fetch("/api/admin/staff", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.accounts)) {
        const map: Record<string, string> = {};
        for (const acc of data.accounts as { doctorId?: string | null; email?: string }[]) {
          if (acc.doctorId && acc.email) {
            map[acc.doctorId] = acc.email;
          }
        }
        setStaffEmailsByDoctorId(map);
      }
    } catch {
      // Non-fatal; fallback stays in place
    }
  };

  useEffect(() => {
    if (authenticated && isLiveBackend) {
      loadStaffAccounts();
    }
  }, [authenticated, isLiveBackend]);

  useEffect(() => {
    if (!newDocDepartmentId && snapshot?.departments?.[0]?.id) {
      setNewDocDepartmentId(snapshot.departments[0].id);
    }
  }, [newDocDepartmentId, snapshot]);

  // Escape-to-close for all open modals and popovers
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (reportDoctorMenuOpen) {
        setReportDoctorMenuOpen(false);
      } else if (modalDeptOpen || modalCabinOpen) {
        setModalDeptOpen(false);
        setModalCabinOpen(false);
      } else if (editDocDeptOpen || editDocCabinOpen) {
        setEditDocDeptOpen(false);
        setEditDocCabinOpen(false);
      } else if (addCabinOpen) {
        setAddCabinOpen(false);
      } else if (addDeptOpen) {
        setAddDeptOpen(false);
      } else if (addDoctorOpen) {
        setAddDoctorOpen(false);
      } else if (editingDoc) {
        setEditingDoc(null);
      } else if (resetModalDoc) {
        setResetModalDoc(null);
      } else if (deleteTargetDoc) {
        setDeleteTargetDoc(null);
        setDeleteConfirmText("");
      } else if (resetQueueConfirmOpen) {
        setResetQueueConfirmOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    reportDoctorMenuOpen,
    modalDeptOpen,
    modalCabinOpen,
    editDocDeptOpen,
    editDocCabinOpen,
    addCabinOpen,
    addDeptOpen,
    addDoctorOpen,
    editingDoc,
    resetModalDoc,
    deleteTargetDoc,
    resetQueueConfirmOpen,
  ]);

  const cabinOptions = useMemo(() => {
    const base = ["Cabin 1", "Cabin 2", "Cabin 3", "Cabin 4", "Cabin 5", "Cabin 6"];
    const fromDocs = doctors.map((d) => d.cabin).filter(Boolean);
    const seen = new Set<string>();
    const result: string[] = [];
    for (const c of [...base, ...fromDocs, ...extraCabins]) {
      const trimmed = c.trim();
      const key = trimmed.toLowerCase();
      if (trimmed && !seen.has(key)) {
        seen.add(key);
        result.push(trimmed);
      }
    }
    return result;
  }, [doctors, extraCabins]);

  const [profileSavedTick, setProfileSavedTick] = useState(false);
  const [closureSavedTick, setClosureSavedTick] = useState(false);

  const handleSaveProfile = async () => {
    const payload = {
      clinicName: bookingStatus.clinicName?.trim() || "",
      clinicLocation: bookingStatus.clinicLocation?.trim() || "",
      clinicTagline: bookingStatus.clinicTagline?.trim() || "",
      supportPhone: bookingStatus.supportPhone?.trim() || "",
    };
    const next = { ...bookingStatus, ...payload, updatedAt: new Date().toISOString() };
    setBookingStatus(next);
    saveClinicBookingStatus(next);
    try {
      const res = await fetch("/api/clinic-status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.error || "Could not save hospital profile.");
        return;
      }
    } catch {
      showToast("Cannot reach the database right now. Check your internet connection and try again.");
      return;
    }
    showToast("Hospital profile saved.");
    setProfileSavedTick(true);
    window.setTimeout(() => setProfileSavedTick(false), 1600);
  };

  const handleSaveClosure = async (override?: Partial<ClinicBookingStatus>) => {
    const payload = {
      isOpen: override?.isOpen ?? bookingStatus.isOpen,
      reason: (override?.reason ?? bookingStatus.reason).trim(),
      message: (override?.message ?? bookingStatus.message).trim(),
      reopenInfo: (override?.reopenInfo ?? bookingStatus.reopenInfo).trim(),
    };
    const next = { ...bookingStatus, ...payload, updatedAt: new Date().toISOString() };
    setBookingStatus(next);
    saveClinicBookingStatus(next);
    try {
      const res = await fetch("/api/clinic-status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.error || "Could not update booking status.");
        return;
      }
    } catch {
      showToast("Cannot reach the database right now. Check your internet connection and try again.");
      return;
    }
    showToast(
      payload.isOpen
        ? "Online token booking is now OPEN."
        : `Online token booking CLOSED (${payload.reason || "Closed"}).`
    );
    if (!override) {
      setClosureSavedTick(true);
      window.setTimeout(() => setClosureSavedTick(false), 1600);
    }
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

  const handleAddDoctorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newDocName.trim();
    const cleanRole = newDocRole.trim();
    const cleanEmail = newDocUsername.trim().toLowerCase();
    const cleanPass = newDocPassword.trim();
    const resolvedPrefix = pickNextAlphabetPrefix(
      doctors.map((d) => d.prefix),
      newDocPrefix || null
    );
    const deptId = newDocDepartmentId || snapshot?.departments?.[0]?.id || "";

    if (!cleanName || !cleanRole || !cleanEmail || cleanPass.length < 8) {
      setAddDocError("Please fill all required fields (password must be at least 8 characters).");
      return;
    }
    if (
      doctors.some(
        (d) =>
          d.prefix.replace(/-$/, "").toUpperCase() === resolvedPrefix.toUpperCase()
      )
    ) {
      setAddDocError(`Prefix "${resolvedPrefix}" is already used by another doctor. Choose a different letter.`);
      return;
    }
    if (!deptId && isLiveBackend) {
      setAddDocError("Please select a department (or create one first).");
      return;
    }
    if (
      doctors.some((d) => d.username.toLowerCase() === cleanEmail)
    ) {
      setAddDocError("A doctor with this login email already exists.");
      return;
    }

    setAddDocError(null);
    setAddDocSubmitting(true);
    try {
      let createdDoctorId = `doc-${Date.now()}`;
      if (isLiveBackend) {
        const docRes = await fetch("/api/doctors", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: cleanName,
            specialty: cleanRole,
            departmentId: deptId,
            cabin: newDocCabin,
            prefix: resolvedPrefix,
          }),
        });
        const docData = await docRes.json().catch(() => ({}));
        if (!docRes.ok) {
          setAddDocError(docData.error || "Could not create doctor profile.");
          return;
        }
        if (docData?.id) createdDoctorId = docData.id;

        const staffRes = await fetch("/api/admin/staff", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: cleanName,
            email: cleanEmail,
            password: cleanPass,
            role: "doctor",
            doctorId: createdDoctorId,
          }),
        });
        const staffData = await staffRes.json().catch(() => ({}));
        if (!staffRes.ok) {
          await refresh();
          setAddDocError(
            staffData.error ||
              "Doctor profile created, but login account failed. Check password or email."
          );
          return;
        }
      }

      const created: PortalDoctorAccount = {
        id: createdDoctorId,
        name: cleanName,
        role: cleanRole,
        hours: "09:00 AM – 05:00 PM",
        cabin: newDocCabin,
        username: cleanEmail,
        password: "",
        prefix: `${resolvedPrefix}-`,
        status: "active",
        attendedCount: 0,
      };
      const updated = [...localDoctorMeta, created];
      setDoctors(updated);
      savePortalDoctors(updated);

      if (isLiveBackend) {
        await Promise.all([refresh(), loadStaffAccounts()]);
      }

      setAddDoctorOpen(false);
      setAddDocError(null);
      setNewDocName("");
      setNewDocRole("");
      setNewDocPrefix("");
      setNewDocUsername("");
      setNewDocPassword("");
      showToast(`${cleanName} added with login (${cleanEmail}).`);
    } catch {
      setAddDocError("Cannot reach the database right now. Check your internet connection and try again.");
    } finally {
      setAddDocSubmitting(false);
    }
  };

  const openEditDoctorModal = (doc: PortalDoctorAccount) => {
    const snapDoc = snapshot?.doctors?.find((d) => d.id === doc.id);
    setEditingDoc(doc);
    setEditDocName(doc.name);
    setEditDocRole(doc.role);
    setEditDocDeptId(snapDoc?.departmentId || snapshot?.departments?.[0]?.id || "");
    setEditDocCabin(doc.cabin);
    setEditDocPrefix(doc.prefix.replace(/-$/, ""));
    setEditDocDeptOpen(false);
    setEditDocCabinOpen(false);
    setEditDocNewCabin("");
    setEditDocError(null);
  };

  const handleSaveEditDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc) return;
    const cleanName = editDocName.trim();
    const cleanRole = editDocRole.trim();
    const cleanCabin = editDocCabin.trim();
    const cleanPrefix = editDocPrefix
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 4);
    if (!cleanName || !cleanRole || !cleanCabin) {
      setEditDocError("Name, specialty, and cabin are required.");
      return;
    }
    if (!cleanPrefix) {
      setEditDocError("Token prefix is required (e.g. A, B, C).");
      return;
    }
    if (
      doctors.some(
        (d) =>
          d.id !== editingDoc.id &&
          d.prefix.replace(/-$/, "").toUpperCase() === cleanPrefix
      )
    ) {
      setEditDocError(`Prefix "${cleanPrefix}" is already used by another doctor.`);
      return;
    }
    setEditDocError(null);
    setEditDocSaving(true);
    try {
      if (isLiveBackend) {
        const res = await fetch("/api/doctors", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            doctorId: editingDoc.id,
            name: cleanName,
            specialty: cleanRole,
            departmentId: editDocDeptId || undefined,
            cabin: cleanCabin,
            prefix: cleanPrefix,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setEditDocError(data.error || "Could not update doctor.");
          return;
        }
        await refresh();
      }
      const updated = localDoctorMeta.map((d) =>
        d.id === editingDoc.id
          ? { ...d, name: cleanName, role: cleanRole, cabin: cleanCabin, prefix: `${cleanPrefix}-` }
          : d
      );
      setDoctors(updated);
      savePortalDoctors(updated);
      showToast(`${cleanName} updated.`);
      setEditingDoc(null);
    } catch {
      setEditDocError("Network error while saving changes.");
    } finally {
      setEditDocSaving(false);
    }
  };

  const handleAddDepartmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newDeptName.trim();
    const code = newDeptCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
    if (!name || !code) {
      setAddDeptError("Department name and code are required.");
      return;
    }
    setAddDeptError(null);
    setAddDeptSubmitting(true);
    try {
      const res = await fetch("/api/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          code,
          floor: newDeptFloor.trim() || "Ground Floor",
          avgServiceMin: 10,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAddDeptError(data.error || "Could not create department.");
        return;
      }
      await refresh();
      if (data?.id) setNewDocDepartmentId(data.id);
      setAddDeptOpen(false);
      setNewDeptName("");
      setNewDeptCode("");
      showToast(`Department "${name}" created.`);
    } catch {
      setAddDeptError("Network error while creating department.");
    } finally {
      setAddDeptSubmitting(false);
    }
  };

  const handleDeleteDepartment = async (deptId: string, deptName: string) => {
    try {
      const res = await fetch(
        `/api/departments?departmentId=${encodeURIComponent(deptId)}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || `Could not remove "${deptName}".`);
        return;
      }
      await refresh();
      const remaining = (snapshot?.departments || []).filter((d) => d.id !== deptId);
      if (newDocDepartmentId === deptId) {
        setNewDocDepartmentId(remaining[0]?.id || "");
      }
      if (editDocDeptId === deptId) {
        setEditDocDeptId(remaining[0]?.id || "");
      }
      showToast(`Department "${deptName}" removed.`);
    } catch {
      showToast("Cannot reach the database right now. Check your internet connection and try again.");
    }
  };

  const handleConfirmDeleteDoctor = async () => {
    if (!deleteTargetDoc) return;
    if (
      deleteConfirmText.trim().toLowerCase() !==
      deleteTargetDoc.name.trim().toLowerCase()
    ) {
      return;
    }
    setDeletingDoc(true);
    try {
      if (isLiveBackend) {
        const res = await fetch(
          `/api/doctors?doctorId=${encodeURIComponent(deleteTargetDoc.id)}`,
          { method: "DELETE" }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            setDeleteTargetDoc(null);
            setDeleteConfirmText("");
            setAuthenticated(false);
            setLoginError(
              "Your browser session switched to a non-admin staff account (Doctor/Receptionist). Sign in as admin@medcueq.com to delete doctors."
            );
            return;
          }
          showToast(data.error || "Could not remove doctor.");
          return;
        }
        await Promise.all([refresh(), loadStaffAccounts()]);
      }
      const remaining = localDoctorMeta.filter((d) => d.id !== deleteTargetDoc.id);
      setDoctors(remaining);
      savePortalDoctors(remaining);
      showToast(`${deleteTargetDoc.name} removed.`);
      setDeleteTargetDoc(null);
      setDeleteConfirmText("");
    } catch {
      showToast("Network error while removing doctor.");
    } finally {
      setDeletingDoc(false);
    }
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
    setResettingQueue(true);
    try {
      const res = await fetch("/api/admin/reset", { method: "POST" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.error || "Could not reset day queue.");
        return;
      }
      await refresh();
      setResetQueueConfirmOpen(false);
      showToast(
        isLiveBackend
          ? "Today's queue reset and baseline restored."
          : "Day queue reset locally."
      );
    } catch {
      showToast("Network error while resetting day queue.");
    } finally {
      setResettingQueue(false);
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
    const q = reportSearch.trim().toLowerCase();
    return liveReportRows.filter((row) => {
      if (reportDoctorFilter !== "all" && row.doctorName !== reportDoctorFilter) {
        return false;
      }
      if (q) {
        const hay = `${row.token} ${row.patientName} ${row.doctorName} ${row.reason} ${row.cabin}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (reportMode === "daily") {
        return row.dateIso === (fromDate || todayIso);
      }
      if (reportMode === "monthly") {
        return row.dateIso.startsWith(monthPrefix);
      }
      return row.dateIso >= fromDate && row.dateIso <= toDate;
    });
  }, [liveReportRows, reportDoctorFilter, reportSearch, reportMode, fromDate, toDate]);

  const reportColumns = useMemo<ColumnDef<PatientReportRow>[]>(
    () => [
      { accessorKey: "token", header: "Token" },
      { accessorKey: "patientName", header: "Patient" },
      { accessorKey: "doctorName", header: "Doctor" },
      { accessorKey: "completedAt", header: "Time" },
      { accessorKey: "waitMin", header: "Wait" },
      { accessorKey: "status", header: "Status" },
    ],
    []
  );

  const reportTable = useReactTable({
    data: filteredReportRows,
    columns: reportColumns,
    state: { sorting: reportSorting },
    onSortingChange: setReportSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const sortedReportRows = reportTable.getRowModel().rows;

  const reportPeriodLabel =
    reportMode === "daily"
      ? `Daily (${(() => {
          const parsed = new Date(`${fromDate || getLocalDateIso()}T00:00:00`);
          return Number.isNaN(parsed.getTime())
            ? fromDate
            : parsed.toLocaleDateString("en-GB", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              });
        })()})`
      : reportMode === "monthly"
        ? `Monthly (${new Date().toLocaleDateString("en-GB", {
            month: "short",
            year: "numeric",
          })})`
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
          backgroundImage: "url('/images/mint-healthcare-bg-desktop.webp')",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div className="w-full max-w-md rounded-[24px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_20px_50px_rgba(23,54,93,0.10)] p-7 space-y-6">
          <div className="flex flex-col items-center text-center gap-2">
            <img
              src="/images/medcueq-logo.png"
              alt="MedcueQ"
              className="h-[52px] w-auto object-contain"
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
              <p
                key={loginError}
                role="alert"
                className="animate-soft-shake text-[12.5px] font-semibold text-[#BE123C] bg-[#FFF1F2] border border-[#FECDD3] rounded-xl px-3 py-2"
              >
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
      className="min-h-dvh w-full text-[var(--text-primary)] flex overflow-x-clip"
      style={{
        backgroundImage: "url('/images/mint-healthcare-bg-desktop.webp')",
        backgroundSize: "cover",
        backgroundPosition: "top right",
      }}
    >
      {/* Left Sidebar */}
      <aside className="hidden md:flex sticky top-0 h-dvh w-[240px] shrink-0 overflow-y-auto no-scrollbar bg-white/95 backdrop-blur-xs border-r border-[#e3edf2] flex-col justify-between p-[18px] select-none">
        <div className="space-y-[18px]">
          {/* Brand */}
          <div className="px-1">
            <img
              src="/images/medcueq-logo.png"
              alt="MedcueQ"
              className="h-[48px] w-auto object-contain"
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

          {/* Navigation */}
          <nav className="relative space-y-1">
            {(
              [
                { key: "overview", label: "Overview", Icon: LayoutDashboard },
                { key: "settings", label: "Doctors", Icon: Stethoscope },
                { key: "reports", label: "Reports", Icon: FileText },
                { key: "display", label: "TV Display", Icon: MonitorPlay },
                { key: "system", label: "System Settings", Icon: SlidersHorizontal },
              ] as const
            ).map(({ key, label, Icon }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`relative w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl font-semibold text-[13px] text-start transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]/40 ${
                    active
                      ? "text-[var(--text-on-primary)]"
                      : "text-[#2E4D70] hover:bg-[#F0F7FF]/80"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="admin-sidebar-active-pill"
                      transition={
                        prefersReduced
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 420, damping: 36, mass: 0.8 }
                      }
                      className="absolute inset-0 rounded-xl bg-[var(--bg-primary)] shadow-[0_6px_16px_rgba(14,116,232,0.24)]"
                    />
                  )}
                  <Icon
                    className={`relative z-10 w-4 h-4 shrink-0 transition-colors duration-150 ${
                      active ? "text-[var(--text-on-primary)]" : "text-[#4B6B8F]"
                    }`}
                  />
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </nav>

          <div className="pt-3 mt-3 border-t border-[#E6F0FA]">
            <button
              type="button"
              onClick={handleAdminLogout}
              className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] hover:bg-[#FFE4E6] hover:border-[#FDA4AF] transition-colors text-start cursor-pointer shadow-2xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-6 h-6 rounded-full bg-[#FFE4E6] text-[#BE123C] flex items-center justify-center shrink-0">
                  <LogOut className="w-3.5 h-3.5" />
                </div>
                <span className="text-[12.5px] font-bold text-[#BE123C]">
                  Sign Out
                </span>
              </div>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 px-4 sm:px-5 xl:px-7 py-6 flex flex-col gap-6">
        {/* Tablet Portrait & Mobile Navigation Pill Bar (< md) */}
        <nav
          aria-label="Admin mobile navigation"
          className="md:hidden flex items-center gap-2 overflow-x-auto pb-1"
        >
          {(
            [
              { key: "overview", label: "Overview" },
              { key: "settings", label: "Doctors" },
              { key: "reports", label: "Reports" },
              { key: "display", label: "TV Display" },
              { key: "system", label: "System" },
            ] as const
          ).map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={`mob-${item.key}`}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`relative inline-flex min-h-[44px] shrink-0 items-center rounded-full px-4 text-[13px] font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
                  active
                    ? "text-[var(--text-on-primary)]"
                    : "border border-[var(--border-alpha)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="admin-mobile-active-pill"
                    transition={
                      prefersReduced
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 420, damping: 36, mass: 0.8 }
                    }
                    className="absolute inset-0 rounded-full bg-[var(--bg-primary)]"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Top Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 py-1.5">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#D7ECFF] to-[#BFEFE4] border-2 border-white shadow-sm flex items-center justify-center shrink-0 overflow-hidden">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={activeTab}
                  initial={prefersReduced ? false : { opacity: 0, scale: 0.75 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.75 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="flex items-center justify-center text-[var(--text-brand)]"
                >
                  {activeTab === "overview" ? (
                    <LayoutDashboard className="w-5 h-5" />
                  ) : activeTab === "reports" ? (
                    <FileText className="w-5 h-5" />
                  ) : activeTab === "display" ? (
                    <MonitorPlay className="w-5 h-5" />
                  ) : activeTab === "system" ? (
                    <SlidersHorizontal className="w-5 h-5" />
                  ) : (
                    <Stethoscope className="w-5 h-5" />
                  )}
                </motion.span>
              </AnimatePresence>
            </div>
            <div className="min-w-0">
              <h1 className="text-[23px] font-extrabold text-[var(--text-primary)] tracking-tight leading-tight">
                {activeTab === "overview"
                  ? "Clinic Overview"
                  : activeTab === "reports"
                    ? "Patient & Attendance Reports"
                    : activeTab === "display"
                      ? "TV Display Preview"
                      : activeTab === "system"
                        ? "System Settings"
                        : "Doctors"}
              </h1>
              <p className="text-[13px] text-[#5B7493] font-medium">
                {activeTab === "overview"
                  ? "Live clinic pulse, doctor load balance, and peak arrival trends."
                  : activeTab === "reports"
                    ? "Filter daily, monthly, or custom date ranges and export as PDF or Excel."
                    : activeTab === "display"
                      ? "Live waiting-room screen preview. Open fullscreen on the lobby TV monitor."
                      : activeTab === "system"
                        ? "Control customer token booking for holidays, closures, and queue maintenance."
                        : "Manage doctors, cabins, departments, and portal logins."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center rounded-full bg-white/95 border border-[#DCEAF7] px-2.5 py-1.5 shadow-sm">
              <ConnectionStatusPill connected={connected || !isLiveBackend} />
            </div>

            <div className="flex items-center gap-2 rounded-full bg-white/95 border border-[#DCEAF7] px-3.5 py-1.5 shadow-sm text-[12.5px] font-semibold">
              <Clock className="w-3.5 h-3.5 text-[var(--text-brand)] shrink-0" />
              {liveNow && (
                <>
                  <span className="tabular-nums text-[var(--text-brand)] font-bold min-w-[82px]">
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
              <span className="tabular-nums text-[#355273]">
                {(liveNow ?? getInternetClientNow()).toLocaleDateString("en-GB", {
                  timeZone: "Asia/Kolkata",
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
              </span>
            </div>
          </div>
        </header>

        <motion.div
          key={activeTab}
          initial={prefersReduced ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="flex-1 flex flex-col gap-4 min-h-0"
        >
        {activeTab === "overview" ? (
          <AdminOverviewTab
            snapshot={snapshot}
            bookingStatus={bookingStatus}
            onAddDoctor={() => {
              setAddDocError(null);
              setNewDocPrefix(pickNextAlphabetPrefix(doctors.map((d) => d.prefix)));
              setAddDoctorOpen(true);
            }}
            onOpenReports={(doctorName) => {
              setReportDoctorFilter(doctorName || "all");
              setActiveTab("reports");
            }}
            onOpenSettings={() => setActiveTab("system")}
            onOpenDoctors={() => setActiveTab("settings")}
          />
        ) : activeTab === "display" ? (
          /* Embedded TV Display Preview (full 16:9 scaled, zero scrollbars) */
          <section className="flex-1 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] px-4 py-3 shadow-[0_6px_18px_rgba(23,54,93,0.04)]">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#2E4D70]">
                <span className="w-2 h-2 rounded-full bg-[#13A47B] animate-pulse" />
                <span>Live Waiting Room Preview</span>
              </div>
              <Link
                href="/display"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-primary)] hover:bg-[#0A63C9] text-[var(--text-on-primary)] px-3.5 py-2 text-[12.5px] font-bold transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open in New Tab</span>
              </Link>
            </div>
            <ScaledTvPreview />
          </section>
        ) : activeTab === "system" ? (
          /* System Settings Tab: Clean 2-column Apple HIG layout */
          <section className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left column: 2 separated cards */}
            <div className="lg:col-span-8 space-y-4">
              {/* Card 1: Hospital Profile */}
              <div className="rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_10px_26px_rgba(23,54,93,0.05)] p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[17px] font-extrabold text-[var(--text-primary)] tracking-tight">
                      Hospital Profile
                    </h2>
                    <p className="text-[12.5px] text-[#5B7493] mt-0.5">
                      Shown across the patient booking portal, clinic sheet, and lobby TV display.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <label className="block">
                    <span className="text-[12px] font-semibold text-[#355273]">
                      Hospital / Clinic Name
                    </span>
                    <input
                      type="text"
                      value={bookingStatus.clinicName || ""}
                      onChange={(e) =>
                        setBookingStatus((prev) => ({ ...prev, clinicName: e.target.value }))
                      }
                      placeholder="Apollo City OPD"
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 text-[13.5px] font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white transition-colors"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[12px] font-semibold text-[#355273]">
                      Location / Branch
                    </span>
                    <input
                      type="text"
                      value={bookingStatus.clinicLocation || ""}
                      onChange={(e) =>
                        setBookingStatus((prev) => ({ ...prev, clinicLocation: e.target.value }))
                      }
                      placeholder="Chennai"
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 text-[13.5px] font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white transition-colors"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[12px] font-semibold text-[#355273]">
                      TV Display Tagline
                    </span>
                    <input
                      type="text"
                      value={bookingStatus.clinicTagline || ""}
                      onChange={(e) =>
                        setBookingStatus((prev) => ({ ...prev, clinicTagline: e.target.value }))
                      }
                      placeholder="Your health. Our priority."
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 text-[13.5px] font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white transition-colors"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[12px] font-semibold text-[#355273]">
                      Reception Desk Phone / Ext
                    </span>
                    <input
                      type="text"
                      value={bookingStatus.supportPhone || ""}
                      onChange={(e) =>
                        setBookingStatus((prev) => ({ ...prev, supportPhone: e.target.value }))
                      }
                      placeholder="Extension 101"
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 text-[13.5px] font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white transition-colors"
                    />
                  </label>
                </div>

                <div className="flex justify-end pt-1">
                  <motion.button
                    type="button"
                    whileTap={prefersReduced ? undefined : { scale: 0.97 }}
                    onClick={handleSaveProfile}
                    className={`min-h-[40px] min-w-[126px] inline-flex items-center justify-center gap-1.5 rounded-xl px-5 text-[13px] font-bold shadow-[0_6px_16px_rgba(14,116,232,0.2)] transition-colors cursor-pointer ${
                      profileSavedTick
                        ? "bg-[#13A47B] text-white shadow-[0_6px_16px_rgba(19,164,123,0.24)]"
                        : "bg-[var(--bg-primary)] hover:bg-[#0A63C9] text-[var(--text-on-primary)]"
                    }`}
                  >
                    {profileSavedTick ? (
                      <>
                        <Check className="w-4 h-4 stroke-[2.6]" />
                        <span>Saved</span>
                      </>
                    ) : (
                      <span>Save Profile</span>
                    )}
                  </motion.button>
                </div>
              </div>

              {/* Card 2: Online Token Booking (progressive disclosure) */}
              <div className="rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_10px_26px_rgba(23,54,93,0.05)] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[17px] font-extrabold text-[var(--text-primary)] tracking-tight">
                      Online Token Booking
                    </h2>
                    <p className="text-[12.5px] text-[#5B7493] mt-0.5">
                      Pause patient token booking during public holidays or clinic closures.
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span
                      className={`rounded-full px-3 py-1 text-[11.5px] font-bold ${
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
                      aria-label="Toggle online token booking"
                      onClick={() =>
                        handleSaveClosure({
                          isOpen: !bookingStatus.isOpen,
                        })
                      }
                      className={`relative flex items-center w-[52px] h-[30px] rounded-full p-[3px] transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E74E8]/40 ${
                        bookingStatus.isOpen ? "bg-[#13A47B]" : "bg-[#BE123C]"
                      }`}
                    >
                      <motion.span
                        initial={false}
                        animate={{ x: bookingStatus.isOpen ? 22 : 0 }}
                        transition={
                          prefersReduced
                            ? { duration: 0 }
                            : { type: "spring", stiffness: 520, damping: 32, mass: 0.65 }
                        }
                        className="w-6 h-6 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.2)]"
                      />
                    </button>
                  </div>
                </div>

                {/* Smooth interruptible CSS Grid accordion (zero height-auto flicker or gap jump) */}
                <div>
                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                    bookingStatus.isOpen
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0 pointer-events-none"
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="rounded-xl bg-[#E8F8F4] border border-[#C2ECE1] px-4 py-3 flex items-center gap-2.5 text-[13px] font-medium text-[#0D5B4E]">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-[#0F8A6B]" />
                      <span>Patients can book new OPD tokens normally. Toggle off to set a holiday closure message.</span>
                    </div>
                  </div>
                </div>

                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                    bookingStatus.isOpen
                      ? "grid-rows-[0fr] opacity-0 pointer-events-none"
                      : "grid-rows-[1fr] opacity-100"
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="space-y-4 pt-3 border-t border-[#EDF3FA]">
                      <div>
                        <p className="text-[12px] font-semibold text-[#355273] mb-2">
                          Closure Reason Preset
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {[
                            {
                              label: "Public Holiday",
                              message:
                                "The clinic is closed today for a scheduled public holiday. Online token booking is temporarily paused.",
                              reopen: "Reopens tomorrow at 09:00 AM",
                            },
                            {
                              label: "Clinic Closed Today",
                              message:
                                "The clinic is closed for the rest of today. Online token booking will resume shortly.",
                              reopen: "Reopens tomorrow at 09:00 AM",
                            },
                            {
                              label: "Maintenance / Staff Meeting",
                              message:
                                "Online token booking is briefly paused for internal maintenance. Please check back soon.",
                              reopen: "Reopens shortly today",
                            },
                          ].map((preset) => {
                            const selected = bookingStatus.reason === preset.label;
                            return (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() =>
                                  setBookingStatus((prev) => ({
                                    ...prev,
                                    reason: preset.label,
                                    message: preset.message,
                                    reopenInfo: preset.reopen,
                                  }))
                                }
                                className={`rounded-xl px-3.5 py-2 text-[12.5px] font-bold border transition-colors cursor-pointer ${
                                  selected
                                    ? "bg-[#EAF4FF] border-[var(--bg-primary)] text-[var(--text-brand)]"
                                    : "bg-[#F8FBFE] border-[#DCEAF7] text-[#476485] hover:bg-[#F0F7FF]"
                                }`}
                              >
                                {preset.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-3">
                        <label className="block">
                          <span className="text-[12px] font-semibold text-[#355273]">
                            Closure Reason
                          </span>
                          <input
                            type="text"
                            value={bookingStatus.reason}
                            onChange={(e) =>
                              setBookingStatus((prev) => ({
                                ...prev,
                                reason: e.target.value,
                              }))
                            }
                            placeholder="e.g. Public Holiday, Festival Closure"
                            className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 text-[13.5px] font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white transition-colors"
                          />
                        </label>

                        <label className="block">
                          <span className="text-[12px] font-semibold text-[#355273]">
                            Message Shown to Patients
                          </span>
                          <textarea
                            rows={2}
                            value={bookingStatus.message}
                            onChange={(e) =>
                              setBookingStatus((prev) => ({ ...prev, message: e.target.value }))
                            }
                            className="mt-1 w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 py-2.5 text-[13.5px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white resize-none transition-colors"
                          />
                        </label>

                        <label className="block">
                          <span className="text-[12px] font-semibold text-[#355273]">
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
                            className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 text-[13.5px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white transition-colors"
                          />
                        </label>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <p className="text-[12px] text-[#5B7493]">
                          When closed, the <strong>Get Your Token</strong> button is paused on the patient app.
                        </p>
                        <motion.button
                          type="button"
                          whileTap={prefersReduced ? undefined : { scale: 0.97 }}
                          onClick={() => handleSaveClosure()}
                          className={`min-h-[40px] min-w-[172px] inline-flex items-center justify-center gap-1.5 rounded-xl px-5 text-[13px] font-bold shadow-sm transition-colors cursor-pointer text-white ${
                            closureSavedTick
                              ? "bg-[#13A47B]"
                              : "bg-[#BE123C] hover:bg-[#9F1239]"
                          }`}
                        >
                          {closureSavedTick ? (
                            <>
                              <Check className="w-4 h-4 stroke-[2.6]" />
                              <span>Saved</span>
                            </>
                          ) : (
                            <span>Save Closure Status</span>
                          )}
                        </motion.button>
                      </div>
                    </div>
                  </div>
                </div>
                </div>
              </div>
            </div>

            {/* Right column: Preview + Danger zone */}
            <div className="lg:col-span-4 space-y-4">
              <div className="rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_10px_26px_rgba(23,54,93,0.05)] p-5 space-y-3">
                <h3 className="text-[15.5px] font-extrabold text-[var(--text-primary)]">
                  Patient Preview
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
                        : "bg-white text-[#BE123C]"
                    }`}
                  >
                    {bookingStatus.isOpen ? "Open Now" : `Closed · ${bookingStatus.reason}`}
                  </span>
                  <p className="text-[12.5px] font-semibold text-[var(--text-primary)] leading-snug">
                    {bookingStatus.isOpen
                      ? `${bookingStatus.clinicName || "Clinic"} is accepting OPD tokens.`
                      : bookingStatus.message}
                  </p>
                  {!bookingStatus.isOpen && (
                    <p className="text-[11.5px] font-bold text-[#BE123C]">
                      {bookingStatus.reopenInfo}
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-[20px] bg-[var(--bg-surface)] border border-rose-200/80 shadow-[0_10px_26px_rgba(23,54,93,0.04)] p-5 space-y-3">
                <h3 className="text-[15.5px] font-extrabold text-[var(--text-primary)]">
                  Queue Maintenance
                </h3>
                <p className="text-[12.5px] text-[#5B7493] leading-snug">
                  Clear today&apos;s queue counters and restore clean baseline data.
                </p>
                <button
                  type="button"
                  onClick={() => setResetQueueConfirmOpen(true)}
                  className="w-full min-h-[42px] rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[13px] font-bold transition-colors cursor-pointer"
                >
                  Reset Day Queue
                </button>
              </div>
            </div>
          </section>
        ) : activeTab === "reports" ? (
          /* Dedicated Reports Tab — Combined Doctor visual shell + Admin sortable table & filters */
          (() => {
            const activeMonthPrefix = getLocalMonthPrefix();
            const monthStart = new Date(`${activeMonthPrefix}-01T00:00:00`);
            const yearNum = monthStart.getFullYear();
            const monthIdx = monthStart.getMonth();
            const daysInMonth = new Date(yearNum, monthIdx + 1, 0).getDate();
            const firstWeekday = (monthStart.getDay() + 6) % 7;
            const visitedDates = new Set(
              liveReportRows
                .filter((row) =>
                  reportDoctorFilter === "all" ? true : row.doctorName === reportDoctorFilter
                )
                .map((row) => row.dateIso)
            );
            const avgWait =
              filteredReportRows.length > 0
                ? Math.round(
                    filteredReportRows.reduce((sum, r) => sum + (Number(r.waitMin) || 0), 0) /
                      filteredReportRows.length
                  )
                : 0;
            const completedCount = filteredReportRows.filter((r) =>
              r.status.toLowerCase().includes("complet")
            ).length;

            return (
              <section className="flex-1 flex flex-col gap-4">
                {/* Gradient Hero Header + Filter Strip (no overflow-hidden so Doctor dropdown floats freely) */}
                <div className="relative z-20 rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_12px_30px_rgba(23,54,93,0.07)]">
                  <div
                    className="rounded-t-[19px] px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-white"
                    style={{
                      background:
                        "linear-gradient(100deg, #0A67DB 0%, #0E74E8 54%, #1EC6B6 100%)",
                    }}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5 text-white" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-[19px] font-extrabold tracking-tight text-white">
                          Patient &amp; Attendance Reports
                        </h2>
                        <p className="text-[12.5px] text-white/90 font-medium">
                          Filter across all doctors, jump by calendar date, and export PDF or Excel.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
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
                        className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-[#0D5B4E] hover:bg-[#0A4A3F] text-white px-4 py-2 text-[13px] font-bold shadow-sm transition-colors cursor-pointer"
                      >
                        <FileSpreadsheet className="w-4 h-4" />
                        <span>Export Excel</span>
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
                        className="inline-flex items-center gap-2 rounded-xl border border-white/40 bg-white/95 hover:bg-white text-[#0A67DB] px-4 py-2 text-[13px] font-bold shadow-xs transition-colors cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        <span>Export PDF</span>
                      </button>
                    </div>
                  </div>

                  {/* Mobile Filter Sheet Trigger */}
                  <div className="flex md:hidden rounded-b-[19px] px-4 py-3 bg-[#F6FAFE] border-t border-[#DCEAF7]">
                    <button
                      type="button"
                      onClick={() => setMobileFiltersOpen(true)}
                      className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#DCEAF7] bg-white px-4 text-[13px] font-bold text-[var(--text-primary)] cursor-pointer shadow-2xs"
                    >
                      <SlidersHorizontal aria-hidden="true" className="w-4 h-4 text-[var(--text-brand)]" />
                      <span>Filter Reports ({filteredReportRows.length})</span>
                    </button>
                  </div>

                  {/* Desktop Filter Strip */}
                  <div className="hidden md:flex rounded-b-[19px] flex-wrap items-end justify-between gap-3 px-5 py-3 bg-[#F6FAFE] border-t border-[#DCEAF7]">
                    <div className="relative inline-flex rounded-xl bg-white border border-[#DCEAF7] p-1 gap-1 shadow-2xs">
                      {(
                        [
                          { key: "daily", label: "Daily" },
                          { key: "monthly", label: "Monthly" },
                          { key: "custom", label: "Custom" },
                        ] as const
                      ).map((opt) => {
                        const active = reportMode === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => {
                              setReportMode(opt.key);
                              const today = getLocalDateIso();
                              if (opt.key === "daily") {
                                setFromDate(today);
                                setToDate(today);
                              } else if (opt.key === "monthly") {
                                setFromDate(`${today.slice(0, 7)}-01`);
                                setToDate(today);
                              }
                            }}
                            className={`relative rounded-lg px-3.5 py-1.5 text-[12.5px] font-bold transition-colors cursor-pointer ${
                              active
                                ? "text-[#0D5B4E]"
                                : "text-[#476485] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="admin-report-mode-pill"
                                transition={
                                  prefersReduced
                                    ? { duration: 0 }
                                    : { type: "spring", stiffness: 440, damping: 36, mass: 0.75 }
                                }
                                className="absolute inset-0 rounded-lg bg-[#E7F8F3] border border-[#BDECE2] shadow-2xs"
                              />
                            )}
                            <span className="relative z-10">{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-end gap-2.5">
                      <div className="relative w-52">
                        <span className="block text-[10.5px] font-bold uppercase tracking-[0.04em] text-[#5B7493] mb-1">
                          Doctor
                        </span>
                        <button
                          type="button"
                          onClick={() => setReportDoctorMenuOpen((o) => !o)}
                          aria-expanded={reportDoctorMenuOpen}
                          className="w-full h-[36px] flex items-center justify-between gap-2 rounded-xl border border-[#DCEAF7] bg-white hover:bg-[#F0F7FF] px-3 text-[12.5px] font-semibold text-[var(--text-primary)] transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30"
                        >
                          <span className="truncate">
                            {reportDoctorFilter === "all"
                              ? "All Doctors"
                              : (() => {
                                  const found = doctors.find((d) => d.name === reportDoctorFilter);
                                  return found ? `${found.name} (${found.cabin})` : reportDoctorFilter;
                                })()}
                          </span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-[#5B7493] shrink-0 transition-transform duration-150 ${
                              reportDoctorMenuOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        <AnimatePresence>
                          {reportDoctorMenuOpen && (
                            <>
                              <div
                                className="fixed inset-0 z-30"
                                onClick={() => setReportDoctorMenuOpen(false)}
                                aria-hidden="true"
                              />
                              <motion.div
                                initial={prefersReduced ? false : { opacity: 0, y: -4, scale: 0.98 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
                                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                                className="absolute left-0 right-0 top-full mt-1.5 z-40 rounded-2xl overflow-hidden bg-white/95 backdrop-blur-xl border border-[#DCEAF7] shadow-[0_14px_32px_rgba(13,35,64,0.16)] p-2"
                              >
                                <div className="max-h-48 overflow-y-auto space-y-0.5 no-scrollbar">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReportDoctorFilter("all");
                                      setReportDoctorMenuOpen(false);
                                    }}
                                    className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[12.5px] font-semibold cursor-pointer ${
                                      reportDoctorFilter === "all"
                                        ? "bg-[#EAF4FF] text-[var(--text-brand)]"
                                        : "text-[#2E4D70] hover:bg-[#F3F8FE]"
                                    }`}
                                  >
                                    <span>All Doctors</span>
                                    {reportDoctorFilter === "all" && (
                                      <Check className="w-3.5 h-3.5 shrink-0" />
                                    )}
                                  </button>
                                  {doctors.map((d) => {
                                    const selected = reportDoctorFilter === d.name;
                                    return (
                                      <button
                                        key={`rep-doc-${d.id}`}
                                        type="button"
                                        onClick={() => {
                                          setReportDoctorFilter(d.name);
                                          setReportDoctorMenuOpen(false);
                                        }}
                                        className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[12.5px] font-semibold cursor-pointer ${
                                          selected
                                            ? "bg-[#EAF4FF] text-[var(--text-brand)]"
                                            : "text-[#2E4D70] hover:bg-[#F3F8FE]"
                                        }`}
                                      >
                                        <span className="truncate">
                                          {d.name}{" "}
                                          <span className="text-[11px] opacity-70">({d.cabin})</span>
                                        </span>
                                        {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                                      </button>
                                    );
                                  })}
                                </div>
                              </motion.div>
                            </>
                          )}
                        </AnimatePresence>
                      </div>

                      <label className="block">
                        <span className="block text-[10.5px] font-bold uppercase tracking-[0.04em] text-[#5B7493] mb-1">
                          From
                        </span>
                        <input
                          type="date"
                          disabled={reportMode !== "custom"}
                          value={fromDate}
                          onChange={(e) => setFromDate(e.target.value)}
                          className="h-[36px] rounded-xl border border-[#DCEAF7] bg-white px-2.5 text-[12.5px] font-semibold text-[var(--text-primary)] disabled:opacity-50"
                        />
                      </label>

                      <label className="block">
                        <span className="block text-[10.5px] font-bold uppercase tracking-[0.04em] text-[#5B7493] mb-1">
                          To
                        </span>
                        <input
                          type="date"
                          disabled={reportMode !== "custom"}
                          value={toDate}
                          onChange={(e) => setToDate(e.target.value)}
                          className="h-[36px] rounded-xl border border-[#DCEAF7] bg-white px-2.5 text-[12.5px] font-semibold text-[var(--text-primary)] disabled:opacity-50"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {/* 2-Column Body: Left Attendance Calendar + Right Summary Banner & Sortable Table */}
                <div className="grid grid-cols-1 lg:grid-cols-[276px_minmax(0,1fr)] gap-4 flex-1 min-h-0 items-stretch">
                  {/* Left: Attendance Calendar */}
                  <div className="self-start rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_10px_26px_rgba(23,54,93,0.05)] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[15px] font-extrabold text-[var(--text-primary)]">
                        Attendance Calendar
                      </h3>
                      <span className="text-[12px] font-bold text-[#5B7493] tabular-nums">
                        {monthStart.toLocaleDateString("en-US", {
                          month: "long",
                          year: "numeric",
                        })}
                      </span>
                    </div>

                    <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-[#6B8299]">
                      {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                        <span key={`${d}-${i}`} className="py-1">
                          {d}
                        </span>
                      ))}
                      {Array.from({ length: firstWeekday }).map((_, idx) => (
                        <span key={`empty-${idx}`} />
                      ))}
                      {Array.from({ length: daysInMonth }).map((_, idx) => {
                        const dayNum = idx + 1;
                        const iso = `${activeMonthPrefix}-${String(dayNum).padStart(2, "0")}`;
                        const hasVisits = visitedDates.has(iso);
                        const isSelected = iso >= fromDate && iso <= toDate;
                        const isToday = iso === getLocalDateIso();
                        return (
                          <button
                            key={iso}
                            type="button"
                            onClick={() => {
                              setReportMode("daily");
                              setFromDate(iso);
                              setToDate(iso);
                            }}
                            className={`relative w-8 h-8 mx-auto rounded-full flex items-center justify-center text-[12px] font-bold tabular-nums transition-all cursor-pointer ${
                              isSelected
                                ? "bg-[var(--bg-primary)] text-white shadow-[0_3px_10px_rgba(14,116,232,0.28)]"
                                : hasVisits
                                  ? "bg-[#E7F8F3] text-[#0D5B4E] hover:bg-[#D5F2E9]"
                                  : "text-[var(--text-primary)] hover:bg-[#F0F7FF]"
                            } ${!isSelected && isToday ? "ring-1 ring-[#0E74E8]/45" : ""}`}
                          >
                            {dayNum}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right: Mint Summary Banner + Sortable @tanstack/react-table */}
                  <div className="flex flex-col gap-4 min-w-0 min-h-0">
                    <div
                      className="shrink-0 relative overflow-hidden rounded-[20px] border border-[#BDECE2] shadow-[0_8px_22px_rgba(19,164,123,0.08)] p-5 pl-6 flex flex-wrap items-center justify-between gap-4"
                      style={{
                        background:
                          "linear-gradient(100deg, #E1F7F0 0%, #EEF6FF 100%)",
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-[#13A47B] to-[#0E74E8]"
                      />
                      <div className="space-y-1 min-w-0">
                        <span className="inline-flex items-center rounded-full bg-white/80 border border-[#BDECE2] px-2.5 py-0.5 text-[11px] font-bold text-[#0D5B4E]">
                          {reportPeriodLabel}
                        </span>
                        <h3 className="text-[18px] font-extrabold text-[var(--text-primary)] truncate">
                          {reportDoctorFilter === "all" ? "All Doctors Overview" : reportDoctorFilter}
                        </h3>
                        <p className="text-[12.5px] font-medium text-[#476485]">
                          {filteredReportRows.length} total · {completedCount} completed · Avg wait{" "}
                          <span className="font-bold text-[var(--text-primary)] tabular-nums">
                            {avgWait} min
                          </span>
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[28px] leading-none font-extrabold text-[var(--text-primary)] tabular-nums">
                          {filteredReportRows.length}
                        </p>
                        <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#0D6B53] mt-1">
                          Records
                        </p>
                      </div>
                    </div>

                    {/* Report Table Card */}
                    <div className="flex-1 rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_10px_26px_rgba(23,54,93,0.05)] p-5 overflow-x-auto">
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5">
                        <h3 className="text-[15.5px] font-extrabold text-[var(--text-primary)]">
                          Patient Visit Records ({sortedReportRows.length})
                        </h3>
                        <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#7A93AF]" />
                  <input
                    type="search"
                    value={reportSearch}
                    onChange={(e) => setReportSearch(e.target.value)}
                    placeholder="Search token or patient…"
                    className="w-full min-h-[36px] rounded-full border border-[#DCEAF7] bg-[#F8FBFE] pl-8.5 pr-3 text-[12.5px] font-medium text-[var(--text-primary)] placeholder:text-[#8CA3BD] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white transition-colors"
                  />
                </div>
              </div>

              {/* Mobile stacked cards (< sm) */}
              <div className="sm:hidden space-y-2.5">
                {filteredReportRows.length === 0 ? (
                  <div className="rounded-2xl border border-[#E7F0FA] bg-[#F8FBFE] py-8 px-4 text-center space-y-1">
                    <p className="text-[13.5px] font-bold text-[var(--text-primary)]">
                      No records found
                    </p>
                    <p className="text-[12px] text-[#5B7493]">
                      Try widening the date range or switching doctors.
                    </p>
                  </div>
                ) : (
                  filteredReportRows.map((row, idx) => {
                    const st = row.status.toLowerCase();
                    const pillClass =
                      st.includes("skip") || st.includes("cancel")
                        ? "bg-rose-50 text-rose-700 border-rose-200"
                        : st.includes("wait") || st.includes("hold")
                        ? "bg-amber-50 text-amber-800 border-amber-200"
                        : st.includes("call") || st.includes("serv")
                        ? "bg-[#EAF4FF] text-[var(--text-brand)] border-[#CFE4FB]"
                        : "bg-[#D9F7EE] text-[#0D6B53] border-[#B7EBDC]";
                    return (
                      <div
                        key={`mob-${row.token}-${row.dateIso}-${row.doctorName}-${idx}`}
                        className="rounded-2xl border border-[#E7F0FA] bg-[#F8FBFE] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center rounded-lg bg-[#EAF4FF] border border-[#D4E7FC] px-2.5 py-0.5 text-[12.5px] font-extrabold text-[var(--text-brand)] tabular-nums">
                            {row.token}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold capitalize ${pillClass}`}
                          >
                            {row.status}
                          </span>
                        </div>
                        <div>
                          <p className="text-[14px] font-bold text-[var(--text-primary)] leading-snug">
                            {row.patientName}
                          </p>
                          <p className="text-[12px] text-[#5B7493] mt-0.5">
                            {row.reason || "General consultation"}
                          </p>
                        </div>
                        <div className="pt-2 border-t border-[#E8F1FA] flex items-center justify-between gap-2 text-[11.5px]">
                          <span className="text-[#3C5878] font-medium truncate">
                            {row.doctorName} · {row.cabin}
                          </span>
                          <span className="shrink-0 tabular-nums font-bold text-[var(--text-primary)]">
                            {row.waitMin} min
                          </span>
                        </div>
                        <p className="text-[11px] text-[#6D85A0] tabular-nums">
                          {row.completedAt} · {row.dateIso}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Desktop CSS Grid table — guaranteed exact header/cell alignment & soft borders */}
              <div className="hidden sm:block rounded-2xl border border-[#DCEAF7] overflow-hidden bg-white">
                <div className="overflow-x-auto no-scrollbar">
                  <div className="min-w-[700px]">
                    {/* Sortable Header row powered by @tanstack/react-table */}
                    {reportTable.getHeaderGroups().map((headerGroup) => (
                      <div
                        key={headerGroup.id}
                        className="grid grid-cols-[104px_minmax(150px,1.25fr)_minmax(150px,1.2fr)_116px_84px_112px] items-center gap-3 px-5 py-3 bg-[#F4F9FF] border-b border-[#DCEAF7] text-[11px] font-bold uppercase tracking-[0.06em] text-[#5B7493]"
                      >
                        {headerGroup.headers.map((header) => {
                          const isRight =
                            header.id === "waitMin" || header.id === "status";
                          const sortDir = header.column.getIsSorted();
                          return (
                            <button
                              key={header.id}
                              type="button"
                              onClick={header.column.getToggleSortingHandler()}
                              className={`inline-flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors cursor-pointer select-none ${
                                isRight ? "justify-end" : "justify-start"
                              }`}
                            >
                              <span>
                                {flexRender(
                                  header.column.columnDef.header,
                                  header.getContext()
                                )}
                              </span>
                              {sortDir === "asc" ? (
                                <ArrowUp className="w-3 h-3 text-[var(--text-brand)]" />
                              ) : sortDir === "desc" ? (
                                <ArrowDown className="w-3 h-3 text-[var(--text-brand)]" />
                              ) : (
                                <ArrowUpDown className="w-3 h-3 opacity-45" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    ))}

                    {/* Body rows */}
                    {sortedReportRows.length === 0 ? (
                      <div className="py-12 px-5 text-center">
                        <p className="text-[14px] font-bold text-[var(--text-primary)]">
                          No patient records match this filter
                        </p>
                        <p className="text-[12.5px] text-[#5B7493] mt-1">
                          Try clearing the search, widening the date range, or choosing All Doctors.
                        </p>
                      </div>
                    ) : (
                      sortedReportRows.map((tableRow, idx) => {
                        const row = tableRow.original;
                        const st = row.status.toLowerCase();
                        const pillClass =
                          st.includes("skip") || st.includes("cancel")
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : st.includes("wait") || st.includes("hold")
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : st.includes("call") || st.includes("serv")
                            ? "bg-[#EAF4FF] text-[var(--text-brand)] border-[#CFE4FB]"
                            : "bg-[#D9F7EE] text-[#0D6B53] border-[#B7EBDC]";
                        const isLast = idx === sortedReportRows.length - 1;
                        const prettyDate = (() => {
                          const d = new Date(`${row.dateIso}T00:00:00`);
                          return Number.isNaN(d.getTime())
                            ? row.dateIso
                            : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
                        })();
                        return (
                          <div
                            key={`${row.token}-${row.dateIso}-${row.doctorName}-${idx}`}
                            className={`grid grid-cols-[104px_minmax(150px,1.25fr)_minmax(150px,1.2fr)_116px_84px_112px] items-center gap-3 px-5 py-3.5 text-[13px] hover:bg-[#F7FAFE] transition-colors ${
                              isLast ? "" : "border-b border-[#E8F1FA]"
                            }`}
                          >
                            <div className="flex items-center">
                              <span className="inline-flex items-center justify-center rounded-lg bg-[#EAF4FF] border border-[#D4E7FC] px-2.5 py-1 text-[12px] font-extrabold text-[var(--text-brand)] tabular-nums tracking-wide min-w-[66px]">
                                {row.token}
                              </span>
                            </div>

                            <div className="min-w-0">
                              <p className="font-bold text-[var(--text-primary)] leading-snug truncate">
                                {row.patientName}
                              </p>
                              <p className="text-[12px] text-[#6A83A0] leading-snug mt-0.5 truncate">
                                {row.reason || "General consultation"}
                              </p>
                            </div>

                            <div className="min-w-0">
                              <p className="font-semibold text-[#2E4D70] leading-snug truncate">
                                {row.doctorName}
                              </p>
                              <p className="text-[12px] text-[#6A83A0] leading-snug mt-0.5 truncate">
                                {row.cabin}
                              </p>
                            </div>

                            <div className="tabular-nums">
                              <p className="font-semibold text-[#2E4D70] leading-snug">
                                {row.completedAt && row.completedAt !== "—" ? row.completedAt : "Pending"}
                              </p>
                              <p className="text-[12px] text-[#6A83A0] leading-snug mt-0.5">
                                {prettyDate}
                              </p>
                            </div>

                            <div className="text-right tabular-nums whitespace-nowrap">
                              <span className="font-bold text-[var(--text-primary)]">
                                {row.waitMin} min
                              </span>
                            </div>

                            <div className="flex justify-end">
                              <span
                                className={`inline-flex items-center justify-center rounded-full border px-3 py-1 text-[11.5px] font-bold capitalize min-w-[88px] ${pillClass}`}
                              >
                                {row.status}
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
                  </div>
                </div>
              </section>
            );
          })()
        ) : (
          /* Doctors View */
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[13px] font-semibold text-[#5B7493]">
                {doctors.length} {doctors.length === 1 ? "doctor" : "doctors"} ·{" "}
                <span className="text-[#0D6B53]">
                  {doctors.filter((d) => d.status === "active").length} active today
                </span>
              </p>
              <button
                type="button"
                onClick={() => {
                  setAddDocError(null);
                  setNewDocPrefix(pickNextAlphabetPrefix(doctors.map((d) => d.prefix)));
                  setAddDoctorOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-primary)] hover:bg-[#0A63C9] text-[var(--text-on-primary)] px-4 py-2 text-[12.5px] font-bold shadow-[0_6px_16px_rgba(14,116,232,0.22)] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Doctor</span>
              </button>
            </div>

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
                        size={48}
                        status={doc.status}
                      />
                      <div>
                        <h2 className="text-[18px] font-extrabold text-[var(--text-primary)] leading-tight">
                          {doc.name}
                        </h2>
                        <p className="text-[12.5px] text-[#5B7493] font-medium">{doc.role}</p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-bold shrink-0 ${
                        doc.status === "active"
                          ? "bg-[#D9F7EE] text-[#0D6B53]"
                          : doc.status === "break"
                          ? "bg-[#FEF3C7] text-[#92400E]"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          doc.status === "active"
                            ? "bg-[#13A47B]"
                            : doc.status === "break"
                            ? "bg-[#D97706]"
                            : "bg-slate-400"
                        }`}
                      />
                      <span>
                        {doc.status === "active"
                          ? "Active today"
                          : doc.status === "break"
                          ? "On break"
                          : "Offline"}
                      </span>
                    </span>
                  </div>

                  <div className="rounded-xl bg-[#F7FAFE] border border-[#E7F0FA] px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[var(--text-primary)] shrink-0">
                        <Building2 className="w-3.5 h-3.5 text-[var(--text-brand)]" />
                        <span>{doc.cabin}</span>
                      </span>
                      {(() => {
                        const deptName = snapshot?.doctors?.find((d) => d.id === doc.id)?.departmentName;
                        if (!deptName) return null;
                        return (
                          <>
                            <span aria-hidden="true" className="w-px h-3.5 bg-[#D4E2F1] shrink-0" />
                            <span className="text-[12px] font-medium text-[#5B7493] truncate">
                              {deptName}
                            </span>
                          </>
                        );
                      })()}
                    </div>
                    <span className="shrink-0 rounded-lg bg-[#EAF4FF] border border-[#D4E7FC] px-2.5 py-0.5 text-[12px] font-extrabold text-[var(--text-brand)] tabular-nums tracking-wide">
                      {doc.prefix}
                    </span>
                  </div>

                  <div className="pt-2.5 border-t border-[#E8F1FA] flex flex-wrap items-center justify-between gap-2 text-[12px]">
                    <span className="inline-flex items-center gap-1.5 text-[#5B7493] font-medium min-w-0 truncate">
                      <Lock className="w-3.5 h-3.5 text-[var(--text-brand)] shrink-0" />
                      <span className="truncate">{doc.username}</span>
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditDoctorModal(doc)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[#2E4D70] hover:bg-[#F0F7FF] hover:text-[var(--text-brand)] font-semibold transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setResetModalDoc(doc)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[var(--text-brand)] hover:bg-[#EAF4FF] font-semibold transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteConfirmText("");
                          setDeleteTargetDoc(doc);
                        }}
                        title={`Remove ${doc.name}`}
                        aria-label={`Remove ${doc.name}`}
                        className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </motion.section>
              ))}
            </div>

          </>
        )}
      </motion.div>
      </main>

      {/* Add Doctor Modal (Apple HIG grouped sheet with inline Department & Cabin pickers) */}
      <AnimatePresence>
        {addDoctorOpen && (
          <motion.div
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => {
              if (modalDeptOpen || modalCabinOpen) {
                setModalDeptOpen(false);
                setModalCabinOpen(false);
              }
            }}
            className="fixed inset-0 z-50 bg-[#0B1F3A]/35 backdrop-blur-sm overflow-y-auto flex items-center justify-center p-4"
          >
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => {
                e.stopPropagation();
                if (modalDeptOpen || modalCabinOpen) {
                  setModalDeptOpen(false);
                  setModalCabinOpen(false);
                }
              }}
              className="w-full max-w-[500px] my-auto rounded-[24px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_24px_64px_rgba(11,31,58,0.22)] p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-[#EAF4FF] text-[var(--text-brand)] flex items-center justify-center shrink-0">
                    <Stethoscope className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-[18px] font-extrabold tracking-tight text-[var(--text-primary)] leading-tight">
                      Add New Doctor
                    </h3>
                    <p className="text-[12.5px] text-[#5B7493]">
                      Profile, cabin assignment, and portal login.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close modal"
                  onClick={() => {
                    setModalDeptOpen(false);
                    setModalCabinOpen(false);
                    setAddDoctorOpen(false);
                  }}
                  className="w-8 h-8 rounded-full bg-[#F3F8FE] hover:bg-[#E5F0FB] text-[#355273] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAddDoctorSubmit} className="space-y-5">
                {/* Group 1: Profile */}
                <div className="space-y-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#6A83A0]">
                    Profile
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block">
                      <span className="text-[12px] font-semibold text-[#355273]">Doctor Name *</span>
                      <input
                        type="text"
                        required
                        value={newDocName}
                        onChange={(e) => setNewDocName(e.target.value)}
                        placeholder="Dr. Arjun Rao"
                        className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 text-[13px] font-medium text-[var(--text-primary)] placeholder:text-[#90A6BE] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white transition-colors"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[12px] font-semibold text-[#355273]">Specialty *</span>
                      <input
                        type="text"
                        required
                        value={newDocRole}
                        onChange={(e) => setNewDocRole(e.target.value)}
                        placeholder="Orthodontist"
                        className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 text-[13px] font-medium text-[var(--text-primary)] placeholder:text-[#90A6BE] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white transition-colors"
                      />
                    </label>
                  </div>
                </div>

                {/* Group 2: Assignment */}
                <div className="space-y-2.5 pt-4 border-t border-[#EDF3FA]">
                  <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#6A83A0]">
                    Assignment
                  </p>

                  {/* Department frosted popover */}
                  <div className="relative" onClick={(e) => e.stopPropagation()}>
                    <span className="block text-[12px] font-semibold text-[#355273] mb-1">
                      Department *
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setModalCabinOpen(false);
                        setModalDeptOpen((o) => !o);
                      }}
                      className="w-full min-h-[42px] flex items-center justify-between gap-2 rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] hover:bg-[#F0F7FF] px-3.5 text-[13px] font-semibold text-[var(--text-primary)] transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30"
                    >
                      <span className="truncate">
                        {(() => {
                          const found = (snapshot?.departments || []).find(
                            (d) => d.id === newDocDepartmentId
                          );
                          return found ? `${found.name} (${found.code})` : "Select department";
                        })()}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#5B7493] shrink-0 transition-transform duration-150 ${
                          modalDeptOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    <AnimatePresence>
                      {modalDeptOpen && (
                        <motion.div
                          initial={prefersReduced ? false : { opacity: 0, y: -4, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
                          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                          className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-2xl bg-white/95 backdrop-blur-xl border border-[#DCEAF7] shadow-[0_14px_32px_rgba(13,35,64,0.16)] p-2 space-y-1"
                        >
                        <div className="max-h-40 overflow-y-auto space-y-0.5 pr-0.5 no-scrollbar">
                          {(snapshot?.departments || []).map((dept) => {
                              const selected = dept.id === newDocDepartmentId;
                              const assignedCount = (snapshot?.doctors || []).filter(
                                (d) => d.departmentId === dept.id
                              ).length;
                              return (
                                <div
                                  key={dept.id}
                                  className="flex items-center gap-1"
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setNewDocDepartmentId(dept.id);
                                      setModalDeptOpen(false);
                                    }}
                                    className={`flex-1 min-w-0 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[12.5px] font-semibold transition-colors cursor-pointer ${
                                      selected
                                        ? "bg-[#EAF4FF] text-[var(--text-brand)]"
                                        : "text-[#2E4D70] hover:bg-[#F3F8FE]"
                                    }`}
                                  >
                                    <span className="truncate">
                                      {dept.name}{" "}
                                      <span className="text-[11px] opacity-70">({dept.code})</span>
                                    </span>
                                    {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                                  </button>
                                  {assignedCount === 0 && (
                                    <button
                                      type="button"
                                      title={`Delete empty department ${dept.name}`}
                                      aria-label={`Delete ${dept.name}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDeleteDepartment(dept.id, dept.name);
                                      }}
                                      className="shrink-0 w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-700 flex items-center justify-center transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                          <div className="pt-1.5 mt-1 border-t border-[#E8F1FA]">
                            <button
                              type="button"
                              onClick={() => {
                                setModalDeptOpen(false);
                                setAddDeptError(null);
                                setAddDeptOpen(true);
                              }}
                              className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-[12.5px] font-bold text-[var(--text-brand)] hover:bg-[#EAF4FF]/70 transition-colors cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add new department…</span>
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Cabin frosted popover + Prefix */}
                  <div className="grid grid-cols-[1fr_104px] gap-3 items-end">
                    <div className="relative min-w-0" onClick={(e) => e.stopPropagation()}>
                      <span className="block text-[12px] font-semibold text-[#355273] mb-1">
                        Cabin
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setModalDeptOpen(false);
                          setModalNewCabin("");
                          setModalCabinOpen((o) => !o);
                        }}
                        className="w-full min-h-[42px] flex items-center justify-between gap-2 rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] hover:bg-[#F0F7FF] px-3.5 text-[13px] font-semibold text-[var(--text-primary)] transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30"
                      >
                        <span className="truncate">{newDocCabin}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#5B7493] shrink-0 transition-transform duration-150 ${
                            modalCabinOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      <AnimatePresence>
                        {modalCabinOpen && (
                          <motion.div
                            initial={prefersReduced ? false : { opacity: 0, y: -4, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
                            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                            className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-2xl bg-white/95 backdrop-blur-xl border border-[#DCEAF7] shadow-[0_14px_32px_rgba(13,35,64,0.16)] p-2 space-y-1"
                          >
                            <div className="max-h-36 overflow-y-auto space-y-0.5 pr-0.5 no-scrollbar">
                              {cabinOptions.map((cabin) => {
                                const selected = cabin.toLowerCase() === newDocCabin.toLowerCase();
                                const isCustomUnassigned =
                                  extraCabins.some((c) => c.toLowerCase() === cabin.toLowerCase()) &&
                                  !doctors.some((d) => d.cabin.toLowerCase() === cabin.toLowerCase());
                                return (
                                  <div key={`modal-${cabin}`} className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setNewDocCabin(cabin);
                                        setModalCabinOpen(false);
                                      }}
                                      className={`flex-1 min-w-0 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[12.5px] font-semibold transition-colors cursor-pointer ${
                                        selected
                                          ? "bg-[#EAF4FF] text-[var(--text-brand)]"
                                          : "text-[#2E4D70] hover:bg-[#F3F8FE]"
                                      }`}
                                    >
                                      <span className="truncate">{cabin}</span>
                                      {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                                    </button>
                                    {isCustomUnassigned && (
                                      <button
                                        type="button"
                                        title={`Remove ${cabin}`}
                                        aria-label={`Remove ${cabin}`}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setExtraCabins((prev) =>
                                            prev.filter((c) => c.toLowerCase() !== cabin.toLowerCase())
                                          );
                                          if (selected) setNewDocCabin("Cabin 1");
                                        }}
                                        className="shrink-0 w-7 h-7 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 flex items-center justify-center transition-colors cursor-pointer"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                            <div className="pt-1.5 mt-1 border-t border-[#E8F1FA]">
                              <button
                                type="button"
                                onClick={() => {
                                  setModalCabinOpen(false);
                                  setNewCabinName("");
                                  setAddCabinError(null);
                                  setAddCabinTarget("add");
                                  setAddCabinOpen(true);
                                }}
                                className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-[12.5px] font-bold text-[var(--text-brand)] hover:bg-[#EAF4FF]/70 transition-colors cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add new cabin…</span>
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    <label className="block">
                      <span className="block text-[12px] font-semibold text-[#355273] mb-1">
                        Prefix *
                      </span>
                      <input
                        type="text"
                        required
                        maxLength={4}
                        value={newDocPrefix}
                        onChange={(e) =>
                          setNewDocPrefix(
                            e.target.value
                              .toUpperCase()
                              .replace(/[^A-Z0-9]/g, "")
                              .slice(0, 4)
                          )
                        }
                        placeholder={pickNextAlphabetPrefix(doctors.map((d) => d.prefix))}
                        title="Pre-filled in alphabetical order (A, B, C…). Edit if you want a custom prefix."
                        className="w-full min-h-[42px] rounded-xl border border-[#DCEAF7] bg-[#F4F9FF] px-3 text-center text-[13.5px] font-extrabold text-[var(--text-brand)] uppercase tracking-wide tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white transition-colors"
                      />
                    </label>
                  </div>
                </div>

                {/* Group 3: Portal Login */}
                <div className="space-y-2.5 pt-4 border-t border-[#EDF3FA]">
                  <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#6A83A0]">
                    Portal Login
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block">
                      <span className="text-[12px] font-semibold text-[#355273]">Login Email *</span>
                      <input
                        type="email"
                        required
                        value={newDocUsername}
                        onChange={(e) => setNewDocUsername(e.target.value)}
                        placeholder="arjun@medcueq.com"
                        className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 text-[13px] font-medium text-[var(--text-primary)] placeholder:text-[#90A6BE] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white transition-colors"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[12px] font-semibold text-[#355273]">Password *</span>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={newDocPassword}
                        onChange={(e) => setNewDocPassword(e.target.value)}
                        placeholder="Min 8 characters"
                        className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 text-[13px] font-medium text-[var(--text-primary)] placeholder:text-[#90A6BE] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white transition-colors"
                      />
                    </label>
                  </div>
                </div>

                {addDocError && (
                  <p
                    key={addDocError}
                    role="alert"
                    className="animate-soft-shake text-[12px] font-semibold text-[#BE123C] bg-[#FFF1F2] border border-[#FECDD3] rounded-xl px-3.5 py-2.5"
                  >
                    {addDocError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setModalDeptOpen(false);
                      setModalCabinOpen(false);
                      setAddDoctorOpen(false);
                    }}
                    className="min-h-[42px] rounded-xl border border-[#DCEAF7] hover:bg-[#F3F8FE] px-4 text-[13px] font-semibold text-[#476485] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={addDocSubmitting}
                    className="min-h-[42px] rounded-xl bg-[var(--bg-primary)] hover:bg-[#0A63C9] disabled:opacity-60 text-[var(--text-on-primary)] px-5 text-[13px] font-bold shadow-[0_6px_16px_rgba(14,116,232,0.22)] transition-colors cursor-pointer"
                  >
                    {addDocSubmitting ? "Creating…" : "Create Doctor"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Reset Password Modal */}
      <AnimatePresence>
      {resetModalDoc && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-[#0B1F3A]/40 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.form
            initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onSubmit={handleResetPasswordSubmit}
            className="w-full max-w-md rounded-[24px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_24px_64px_rgba(11,31,58,0.22)] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[17px] font-extrabold text-[var(--text-primary)]">
                Update Password — {resetModalDoc.name}
              </h3>
              <button
                type="button"
                onClick={() => setResetModalDoc(null)}
                className="w-8 h-8 rounded-full bg-[#F3F8FE] hover:bg-[#E5F0FB] text-[#355273] flex items-center justify-center cursor-pointer transition-colors"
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
              minLength={8}
              value={newResetPassword}
              onChange={(e) => setNewResetPassword(e.target.value)}
              placeholder="New password (min 8 chars)"
              className="w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 py-2.5 text-[13.5px] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white transition-colors"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetModalDoc(null)}
                className="rounded-xl border border-[#DCEAF7] hover:bg-[#F3F8FE] px-4 py-2 text-[13px] font-semibold text-[#476485] cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[var(--bg-primary)] hover:bg-[#0A63C9] text-[var(--text-on-primary)] px-4 py-2 text-[13px] font-bold cursor-pointer transition-colors"
              >
                Save Password
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
      </AnimatePresence>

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
                <div className="relative inline-flex w-full rounded-xl bg-[#F4F9FF] border border-[#DCEAF7] p-1">
                  {(["daily", "monthly", "custom"] as const).map((m) => {
                    const active = reportMode === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setReportMode(m)}
                        className={`relative min-h-[40px] flex-1 rounded-lg text-[12.5px] font-bold capitalize transition-colors cursor-pointer ${
                          active ? "text-[var(--text-on-primary)]" : "text-[#476485]"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="admin-mobile-report-mode-pill"
                            transition={
                              prefersReduced
                                ? { duration: 0 }
                                : { type: "spring", stiffness: 440, damping: 36, mass: 0.75 }
                            }
                            className="absolute inset-0 rounded-lg bg-[var(--bg-primary)] shadow-[0_4px_12px_rgba(14,116,232,0.22)]"
                          />
                        )}
                        <span className="relative z-10">{m}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="relative">
                <span className="block text-[12px] font-bold text-[#5B7493] mb-1">Doctor Filter</span>
                <button
                  type="button"
                  onClick={() => setMobileReportDoctorMenuOpen((o) => !o)}
                  className="min-h-[44px] w-full flex items-center justify-between gap-2 rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 text-[13.5px] font-semibold text-[var(--text-primary)] cursor-pointer"
                >
                  <span className="truncate">
                    {reportDoctorFilter === "all"
                      ? "All Doctors"
                      : (() => {
                          const found = doctors.find((d) => d.name === reportDoctorFilter);
                          return found ? `${found.name} (${found.cabin})` : reportDoctorFilter;
                        })()}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#5B7493] shrink-0 transition-transform duration-150 ${
                      mobileReportDoctorMenuOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                <AnimatePresence>
                  {mobileReportDoctorMenuOpen && (
                    <motion.div
                      initial={prefersReduced ? false : { opacity: 0, y: -4, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
                      transition={{ duration: 0.14 }}
                      className="mt-1.5 rounded-2xl overflow-hidden bg-white border border-[#DCEAF7] shadow-[0_12px_28px_rgba(13,35,64,0.12)] p-2"
                    >
                      <div className="max-h-44 overflow-y-auto space-y-0.5 no-scrollbar">
                        <button
                          type="button"
                          onClick={() => {
                            setReportDoctorFilter("all");
                            setMobileReportDoctorMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-[13px] font-semibold cursor-pointer ${
                            reportDoctorFilter === "all"
                              ? "bg-[#EAF4FF] text-[var(--text-brand)]"
                              : "text-[#2E4D70]"
                          }`}
                        >
                          <span>All Doctors</span>
                          {reportDoctorFilter === "all" && <Check className="w-3.5 h-3.5" />}
                        </button>
                        {doctors.map((d) => {
                          const selected = reportDoctorFilter === d.name;
                          return (
                            <button
                              key={`mob-rep-doc-${d.id}`}
                              type="button"
                              onClick={() => {
                                setReportDoctorFilter(d.name);
                                setMobileReportDoctorMenuOpen(false);
                              }}
                              className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-[13px] font-semibold cursor-pointer ${
                                selected
                                  ? "bg-[#EAF4FF] text-[var(--text-brand)]"
                                  : "text-[#2E4D70]"
                              }`}
                            >
                              <span className="truncate">{d.name} ({d.cabin})</span>
                              {selected && <Check className="w-3.5 h-3.5" />}
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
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

      {/* Edit Doctor Modal */}
      <AnimatePresence>
        {editingDoc && (
          <motion.div
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => {
              if (editDocDeptOpen || editDocCabinOpen) {
                setEditDocDeptOpen(false);
                setEditDocCabinOpen(false);
              }
            }}
            className="fixed inset-0 z-50 bg-[#0B1F3A]/35 backdrop-blur-sm overflow-y-auto flex items-center justify-center p-4"
          >
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => {
                e.stopPropagation();
                if (editDocDeptOpen || editDocCabinOpen) {
                  setEditDocDeptOpen(false);
                  setEditDocCabinOpen(false);
                }
              }}
              className="w-full max-w-[460px] my-auto rounded-[24px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_24px_64px_rgba(11,31,58,0.22)] p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-[18px] font-extrabold tracking-tight text-[var(--text-primary)] leading-tight">
                    Edit Doctor
                  </h3>
                  <p className="text-[12.5px] text-[#5B7493]">
                    Update profile, department, or cabin assignment.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close modal"
                  onClick={() => {
                    setEditDocDeptOpen(false);
                    setEditDocCabinOpen(false);
                    setEditingDoc(null);
                  }}
                  className="w-8 h-8 rounded-full bg-[#F3F8FE] hover:bg-[#E5F0FB] text-[#355273] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEditDoctor} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-[12px] font-semibold text-[#355273]">Doctor Name *</span>
                    <input
                      type="text"
                      required
                      value={editDocName}
                      onChange={(e) => setEditDocName(e.target.value)}
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 text-[13px] font-medium focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[12px] font-semibold text-[#355273]">Specialty *</span>
                    <input
                      type="text"
                      required
                      value={editDocRole}
                      onChange={(e) => setEditDocRole(e.target.value)}
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 text-[13px] font-medium focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white"
                    />
                  </label>
                </div>

                {/* Department frosted picker */}
                <div className="relative" onClick={(e) => e.stopPropagation()}>
                  <span className="block text-[12px] font-semibold text-[#355273] mb-1">
                    Department
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditDocCabinOpen(false);
                      setEditDocDeptOpen((o) => !o);
                    }}
                    className="w-full min-h-[42px] flex items-center justify-between gap-2 rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] hover:bg-[#F0F7FF] px-3.5 text-[13px] font-semibold text-[var(--text-primary)] cursor-pointer"
                  >
                    <span className="truncate">
                      {(() => {
                        const found = (snapshot?.departments || []).find((d) => d.id === editDocDeptId);
                        return found ? `${found.name} (${found.code})` : "Select department";
                      })()}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#5B7493] shrink-0 transition-transform duration-150 ${
                        editDocDeptOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  <AnimatePresence>
                    {editDocDeptOpen && (
                      <motion.div
                        initial={prefersReduced ? false : { opacity: 0, y: -4, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
                        transition={{ duration: 0.14 }}
                        className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-2xl overflow-hidden bg-white/95 backdrop-blur-xl border border-[#DCEAF7] shadow-[0_14px_32px_rgba(13,35,64,0.16)] p-2"
                      >
                        <div className="max-h-44 overflow-y-auto space-y-0.5 pr-0.5 no-scrollbar">
                          {(snapshot?.departments || []).map((dept) => {
                            const selected = dept.id === editDocDeptId;
                            const assignedCount = (snapshot?.doctors || []).filter(
                              (d) => d.departmentId === dept.id
                            ).length;
                            return (
                              <div key={`edit-dept-${dept.id}`} className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditDocDeptId(dept.id);
                                    setEditDocDeptOpen(false);
                                  }}
                                  className={`flex-1 min-w-0 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[12.5px] font-semibold cursor-pointer ${
                                    selected
                                      ? "bg-[#EAF4FF] text-[var(--text-brand)]"
                                      : "text-[#2E4D70] hover:bg-[#F3F8FE]"
                                  }`}
                                >
                                  <span className="truncate">{dept.name} ({dept.code})</span>
                                  {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                                </button>
                                {assignedCount === 0 && (
                                  <button
                                    type="button"
                                    title={`Delete empty department ${dept.name}`}
                                    aria-label={`Delete ${dept.name}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDeleteDepartment(dept.id, dept.name);
                                    }}
                                    className="shrink-0 w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-700 flex items-center justify-center transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Cabin frosted picker + editable Prefix */}
                <div className="grid grid-cols-[1fr_104px] gap-3 items-end">
                <div className="relative min-w-0" onClick={(e) => e.stopPropagation()}>
                  <span className="block text-[12px] font-semibold text-[#355273] mb-1">
                    Cabin
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditDocDeptOpen(false);
                      setEditDocNewCabin("");
                      setEditDocCabinOpen((o) => !o);
                    }}
                    className="w-full min-h-[42px] flex items-center justify-between gap-2 rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] hover:bg-[#F0F7FF] px-3.5 text-[13px] font-semibold text-[var(--text-primary)] cursor-pointer"
                  >
                    <span className="truncate">{editDocCabin}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#5B7493] shrink-0 transition-transform duration-150 ${
                        editDocCabinOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  <AnimatePresence>
                    {editDocCabinOpen && (
                      <motion.div
                        initial={prefersReduced ? false : { opacity: 0, y: -4, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
                        transition={{ duration: 0.14 }}
                        className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-2xl bg-white/95 backdrop-blur-xl border border-[#DCEAF7] shadow-[0_14px_32px_rgba(13,35,64,0.16)] p-2 space-y-1"
                      >
                        <div className="max-h-36 overflow-y-auto space-y-0.5 pr-0.5 no-scrollbar">
                          {cabinOptions.map((cabin) => {
                            const selected = cabin.toLowerCase() === editDocCabin.toLowerCase();
                            const isCustomUnassigned =
                              extraCabins.some((c) => c.toLowerCase() === cabin.toLowerCase()) &&
                              !doctors.some((d) => d.cabin.toLowerCase() === cabin.toLowerCase());
                            return (
                              <div key={`edit-cab-${cabin}`} className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditDocCabin(cabin);
                                    setEditDocCabinOpen(false);
                                  }}
                                  className={`flex-1 min-w-0 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[12.5px] font-semibold cursor-pointer ${
                                    selected
                                      ? "bg-[#EAF4FF] text-[var(--text-brand)]"
                                      : "text-[#2E4D70] hover:bg-[#F3F8FE]"
                                  }`}
                                >
                                  <span className="truncate">{cabin}</span>
                                  {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                                </button>
                                {isCustomUnassigned && (
                                  <button
                                    type="button"
                                    title={`Remove ${cabin}`}
                                    aria-label={`Remove ${cabin}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setExtraCabins((prev) =>
                                        prev.filter((c) => c.toLowerCase() !== cabin.toLowerCase())
                                      );
                                      if (selected) setEditDocCabin("Cabin 1");
                                    }}
                                    className="shrink-0 w-7 h-7 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 flex items-center justify-center transition-colors cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                        <div className="pt-1.5 mt-1 border-t border-[#E8F1FA]">
                          <button
                            type="button"
                            onClick={() => {
                              setEditDocCabinOpen(false);
                              setNewCabinName("");
                              setAddCabinError(null);
                              setAddCabinTarget("edit");
                              setAddCabinOpen(true);
                            }}
                            className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-[12.5px] font-bold text-[var(--text-brand)] hover:bg-[#EAF4FF]/70 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add new cabin…</span>
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <label className="block">
                  <span className="block text-[12px] font-semibold text-[#355273] mb-1">
                    Prefix *
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={4}
                    value={editDocPrefix}
                    onChange={(e) =>
                      setEditDocPrefix(
                        e.target.value
                          .toUpperCase()
                          .replace(/[^A-Z0-9]/g, "")
                          .slice(0, 4)
                      )
                    }
                    title="Token prefix for this doctor (e.g. A, B, C)."
                    className="w-full min-h-[42px] rounded-xl border border-[#DCEAF7] bg-[#F4F9FF] px-3 text-center text-[13.5px] font-extrabold text-[var(--text-brand)] uppercase tracking-wide tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white transition-colors"
                  />
                </label>
                </div>

                {editDocError && (
                  <p className="text-[12px] font-semibold text-[#BE123C] bg-[#FFF1F2] border border-[#FECDD3] rounded-xl px-3.5 py-2.5">
                    {editDocError}
                  </p>
                )}

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditDocDeptOpen(false);
                      setEditDocCabinOpen(false);
                      setEditingDoc(null);
                    }}
                    className="min-h-[42px] rounded-xl border border-[#DCEAF7] hover:bg-[#F3F8FE] px-4 text-[13px] font-semibold text-[#476485] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={editDocSaving}
                    className="min-h-[42px] rounded-xl bg-[var(--bg-primary)] hover:bg-[#0A63C9] disabled:opacity-60 text-[var(--text-on-primary)] px-5 text-[13px] font-bold cursor-pointer"
                  >
                    {editDocSaving ? "Saving…" : "Save Changes"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Department Modal (Apple HIG animated, never closes on outside tap) */}
      <AnimatePresence>
        {addDeptOpen && (
          <motion.div
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-[60] bg-[#0B1F3A]/40 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-md rounded-[24px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_24px_64px_rgba(11,31,58,0.22)] p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-[17px] font-extrabold text-[var(--text-primary)] tracking-tight">
                    New Department
                  </h3>
                  <p className="text-[12px] text-[#5B7493]">
                    Adds a category patients can filter on the booking screen.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close modal"
                  onClick={() => setAddDeptOpen(false)}
                  className="w-8 h-8 rounded-full bg-[#F3F8FE] hover:bg-[#E5F0FB] text-[#355273] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleAddDepartmentSubmit} className="space-y-4">
                <div className="grid grid-cols-[1fr_110px] gap-3">
                  <label className="block">
                    <span className="text-[12px] font-semibold text-[#355273]">Name *</span>
                    <input
                      type="text"
                      required
                      autoFocus
                      value={newDeptName}
                      onChange={(e) => setNewDeptName(e.target.value)}
                      placeholder="Cardiology"
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 text-[13px] font-medium focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white transition-colors"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[12px] font-semibold text-[#355273]">Code *</span>
                    <input
                      type="text"
                      required
                      value={newDeptCode}
                      onChange={(e) => setNewDeptCode(e.target.value.toUpperCase().slice(0, 6))}
                      placeholder="CAR"
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3 text-center text-[13px] font-bold uppercase focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white transition-colors"
                    />
                  </label>
                </div>
                {addDeptError && (
                  <p className="text-[12px] font-semibold text-[#BE123C] bg-[#FFF1F2] border border-[#FECDD3] rounded-xl px-3 py-2">
                    {addDeptError}
                  </p>
                )}
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setAddDeptOpen(false)}
                    className="min-h-[40px] rounded-xl border border-[#DCEAF7] hover:bg-[#F3F8FE] px-4 text-[13px] font-semibold text-[#476485] cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                  <motion.button
                    type="submit"
                    whileTap={prefersReduced ? undefined : { scale: 0.97 }}
                    disabled={addDeptSubmitting}
                    className="min-h-[40px] rounded-xl bg-[var(--bg-primary)] hover:bg-[#0A63C9] disabled:opacity-60 text-[var(--text-on-primary)] px-4 text-[13px] font-bold cursor-pointer transition-colors"
                  >
                    {addDeptSubmitting ? "Saving…" : "Create Department"}
                  </motion.button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Cabin Modal (matching Apple HIG animated modal, never closes on outside tap) */}
      <AnimatePresence>
        {addCabinOpen && (
          <motion.div
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-[60] bg-[#0B1F3A]/40 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-sm rounded-[24px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_24px_64px_rgba(11,31,58,0.22)] p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-[17px] font-extrabold text-[var(--text-primary)] tracking-tight">
                    New Cabin
                  </h3>
                  <p className="text-[12px] text-[#5B7493]">
                    Add a cabin or room to assign to doctors.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close modal"
                  onClick={() => setAddCabinOpen(false)}
                  className="w-8 h-8 rounded-full bg-[#F3F8FE] hover:bg-[#E5F0FB] text-[#355273] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = newCabinName.trim();
                  if (!clean) {
                    setAddCabinError("Please enter a cabin name.");
                    return;
                  }
                  setExtraCabins((prev) =>
                    prev.some((c) => c.toLowerCase() === clean.toLowerCase())
                      ? prev
                      : [...prev, clean]
                  );
                  if (addCabinTarget === "edit") {
                    setEditDocCabin(clean);
                  } else {
                    setNewDocCabin(clean);
                  }
                  setAddCabinOpen(false);
                  setNewCabinName("");
                  setAddCabinError(null);
                  showToast(`Added "${clean}".`);
                }}
                className="space-y-4"
              >
                <label className="block">
                  <span className="text-[12px] font-semibold text-[#355273]">Cabin Name *</span>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={newCabinName}
                    onChange={(e) => {
                      setNewCabinName(e.target.value);
                      setAddCabinError(null);
                    }}
                    placeholder="e.g. Cabin 7 or Room 204"
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3.5 text-[13px] font-medium focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white transition-colors"
                  />
                </label>
                {addCabinError && (
                  <p className="text-[12px] font-semibold text-[#BE123C] bg-[#FFF1F2] border border-[#FECDD3] rounded-xl px-3 py-2">
                    {addCabinError}
                  </p>
                )}
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setAddCabinOpen(false)}
                    className="min-h-[40px] rounded-xl border border-[#DCEAF7] hover:bg-[#F3F8FE] px-4 text-[13px] font-semibold text-[#476485] cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                  <motion.button
                    type="submit"
                    whileTap={prefersReduced ? undefined : { scale: 0.97 }}
                    className="min-h-[40px] rounded-xl bg-[var(--bg-primary)] hover:bg-[#0A63C9] text-[var(--text-on-primary)] px-4 text-[13px] font-bold cursor-pointer transition-colors"
                  >
                    Add Cabin
                  </motion.button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Remove Doctor Confirmation Modal (requires typing doctor's name) */}
      <AnimatePresence>
        {deleteTargetDoc && (() => {
          const isMatch =
            deleteConfirmText.trim().toLowerCase() ===
            deleteTargetDoc.name.trim().toLowerCase();
          return (
            <motion.div
              initial={prefersReduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-[60] bg-[#0B1F3A]/40 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <motion.form
                initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                onClick={(e) => e.stopPropagation()}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (isMatch && !deletingDoc) handleConfirmDeleteDoctor();
                }}
                className="w-full max-w-sm rounded-[24px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_24px_64px_rgba(11,31,58,0.22)] p-6 space-y-4"
              >
                <div className="space-y-1">
                  <h3 className="text-[17px] font-extrabold text-[var(--text-primary)] tracking-tight">
                    Remove {deleteTargetDoc.name}?
                  </h3>
                  <p className="text-[13px] text-[#5B7493] leading-snug">
                    This removes the doctor from the live queue and booking screens. Historical token records are preserved.
                  </p>
                </div>

                <label className="block">
                  <span className="block text-[12px] font-semibold text-[#355273] mb-1.5">
                    Type{" "}
                    <span className="font-extrabold text-[var(--text-primary)] select-all">
                      {deleteTargetDoc.name}
                    </span>{" "}
                    to confirm
                  </span>
                  <input
                    type="text"
                    autoFocus
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder={deleteTargetDoc.name}
                    className={`w-full min-h-[42px] rounded-xl border px-3.5 text-[13px] font-medium text-[var(--text-primary)] placeholder:text-[#98AEC5] focus:outline-none focus:ring-2 transition-colors ${
                      isMatch
                        ? "border-[#13A47B] bg-[#F2FBF8] focus:ring-[#13A47B]/30"
                        : "border-[#DCEAF7] bg-[#F8FBFE] focus:ring-rose-500/25 focus:bg-white"
                    }`}
                  />
                </label>

                <div className="flex justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteConfirmText("");
                      setDeleteTargetDoc(null);
                    }}
                    className="min-h-[40px] rounded-xl border border-[#DCEAF7] hover:bg-[#F3F8FE] px-4 text-[13px] font-semibold text-[#476485] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!isMatch || deletingDoc}
                    className="min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white px-4 text-[13px] font-bold transition-colors cursor-pointer"
                  >
                    {deletingDoc ? "Removing…" : "Remove Doctor"}
                  </button>
                </div>
              </motion.form>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Reset Day Queue Confirmation Modal */}
      <AnimatePresence>
      {resetQueueConfirmOpen && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[60] bg-[#0B1F3A]/45 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-sm rounded-[24px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_24px_64px_rgba(11,31,58,0.22)] p-6 space-y-4"
          >
            <h3 className="text-[17px] font-extrabold text-[var(--text-primary)]">
              Reset today&apos;s queue?
            </h3>
            <p className="text-[13px] text-[#5B7493]">
              This clears current queue tokens and restores the baseline hospital data. Make sure clinic hours have ended before resetting.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setResetQueueConfirmOpen(false)}
                className="rounded-xl border border-[#DCEAF7] hover:bg-[#F3F8FE] px-4 py-2 text-[13px] font-semibold text-[#476485] cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resettingQueue}
                onClick={handleResetDayQueue}
                className="rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white px-4 py-2 text-[13px] font-bold cursor-pointer transition-colors"
              >
                {resettingQueue ? "Resetting..." : "Yes, Reset Queue"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Toast */}
      <PortalToast message={toast} />
    </div>
  );
}
