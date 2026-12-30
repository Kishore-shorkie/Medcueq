"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  BarChart3,
  Bell,
  Building2,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileText,
  History,
  Info,
  LayoutGrid,
  Lock,
  LogOut,
  MonitorPlay,
  Pause,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  Stethoscope,
  User,
  Users,
  X,
} from "lucide-react";
import { useQueueStream } from "@/hooks/useQueueStream";
import {
  formatClinicTime,
  getInternetClientNow,
  getLocalDateIso,
  syncClientClockFromServer,
} from "@/lib/dateUtils";
import { deriveDoctorPrefix } from "@/lib/utils";
import { authClient, signIn, signOut, useSession } from "@/lib/auth-client";
import { ConnectionStatusPill } from "@/components/portal/ConnectionStatusPill";
import { PortalToast } from "@/components/portal/PortalToast";
import { StaffAvatar } from "@/components/portal/StaffAvatar";
import type { DoctorStatus, Token, TokenPriority } from "@/lib/types";
import {
  DEFAULT_PORTAL_DOCTORS,
  downloadPdfReport,
  generateBrandedPdfBlob,
  getDoctorSessionId,
  loadDoctorAvatars,
  loadPortalDoctors,
  saveDoctorAvatar,
  setDoctorSessionId,
  type PatientReportRow,
  type PortalDoctorAccount,
} from "@/lib/portalAuth";

interface DoctorProfile {
  id: string;
  name: string;
  cabin: string;
  prefix: string;
  avatarUrl?: string | null;
  departmentName: string;
  status: DoctorStatus;
}

interface DoctorQueueItem {
  id: number;
  tokenNumber: string;
  patientName: string;
  ageLabel: string;
  genderLabel: string;
  tagLabel:
    | "Critical · Severe Condition"
    | "Geriatric Priority (Aged)"
    | "Clinical Priority · Urgent"
    | "Senior Priority"
    | "Routine"
    | "Follow-up";
  priority?: TokenPriority;
  urgencyNote?: string | null;
  reason: string;
  startedAt: string;
  note?: string;
  completedAt?: string;
  dateIso?: string;
}

interface PriorityAlertItem {
  id: string;
  tokenNumber: string;
  patientName: string;
  priority: "priority" | "emergency";
  timeLabel: string;
  unread: boolean;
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
    token.priority === "emergency"
      ? "Critical · Severe Condition"
      : token.priority === "priority"
        ? typeof token.patientAge === "number" && token.patientAge >= 60
          ? "Geriatric Priority (Aged)"
          : "Clinical Priority · Urgent"
        : token.patientType === "existing"
          ? "Follow-up"
          : "Routine";
  const startedAt = token.servingAt || token.calledAt
    ? formatClinicTime(token.servingAt || token.calledAt!)
    : "—";
  return {
    id: token.id,
    tokenNumber: token.tokenNumber,
    patientName: token.patientName,
    ageLabel,
    genderLabel,
    tagLabel,
    priority: token.priority,
    urgencyNote: token.urgencyNote ?? null,
    reason: token.reason || "General consultation",
    startedAt,
  };
}

export default function DoctorPortalPage() {
  const prefersReduced = useReducedMotion();
  const { snapshot, connected, refresh } = useQueueStream();

  const [liveClock, setLiveClock] = useState<Date>(() => getInternetClientNow());

  useEffect(() => {
    syncClientClockFromServer(snapshot?.updatedAt);
    setLiveClock(getInternetClientNow());
  }, [snapshot?.updatedAt]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setLiveClock(getInternetClientNow());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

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
  const [activeTab, setActiveTab] = useState<"doctor" | "queue" | "reports">("doctor");
  const [queueSearch, setQueueSearch] = useState("");
  const [doctorMenuOpen, setDoctorMenuOpen] = useState(false);
  const [selectedClinic, setSelectedClinic] = useState({
    name: "ABC Dental Clinic",
    location: "Suchindrum, TN",
  });
  const [clinicMenuOpen, setClinicMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [priorityAlerts, setPriorityAlerts] = useState<PriorityAlertItem[]>([]);
  const seenPriorityRef = useRef<Map<number, TokenPriority>>(new Map());
  const priorityInitRef = useRef(false);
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
  const [signingOut, setSigningOut] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [recallConfirmOpen, setRecallConfirmOpen] = useState(false);
  const [downloadReportModalOpen, setDownloadReportModalOpen] = useState(false);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [reportPeriodMode, setReportPeriodMode] = useState<"daily" | "monthly" | "custom">("daily");
  const [profilePhotoModalOpen, setProfilePhotoModalOpen] = useState(false);

  // Escape-to-close for open popovers and modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (notificationsOpen) setNotificationsOpen(false);
      else if (doctorMenuOpen) setDoctorMenuOpen(false);
      else if (clinicMenuOpen) setClinicMenuOpen(false);
      else if (datePickerOpen) setDatePickerOpen(false);
      else if (pdfPreviewUrl) setPdfPreviewUrl(null);
      else if (profilePhotoModalOpen) setProfilePhotoModalOpen(false);
      else if (downloadReportModalOpen) setDownloadReportModalOpen(false);
      else if (signOutConfirmOpen) setSignOutConfirmOpen(false);
      else if (recallConfirmOpen) setRecallConfirmOpen(false);
      else if (reportsOpen) setReportsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    notificationsOpen,
    doctorMenuOpen,
    clinicMenuOpen,
    datePickerOpen,
    pdfPreviewUrl,
    profilePhotoModalOpen,
    downloadReportModalOpen,
    signOutConfirmOpen,
    recallConfirmOpen,
    reportsOpen,
  ]);
  const [pendingAvatarPreview, setPendingAvatarPreview] = useState<string | null>(null);
  const [avatarZoom, setAvatarZoom] = useState(1.2);
  const [avatarOffsetX, setAvatarOffsetX] = useState(0);
  const [avatarOffsetY, setAvatarOffsetY] = useState(0);
  const [avatarDims, setAvatarDims] = useState<{ w: number; h: number } | null>(null);
  const [isDraggingAvatar, setIsDraggingAvatar] = useState(false);
  const avatarDragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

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
    if (signingOut) return;
    const user = session?.user as { role?: string; doctorId?: string | null; id?: string; name?: string } | undefined;
    if (user && user.role === "doctor") {
      let targetId = user.doctorId || "";
      if (!targetId && snapshot?.doctors?.length && user.name) {
        const matched = snapshot.doctors.find(
          (d) => d.name.trim().toLowerCase() === user.name!.trim().toLowerCase()
        );
        if (matched) targetId = matched.id;
      }
      if (!targetId && snapshot?.doctors?.length) {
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
  }, [session, sessionPending, snapshot?.doctors, signingOut]);

  const handleDoctorLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    try {
      const result = await signIn.email({
        email: loginUsername.trim().toLowerCase(),
        password: loginPassword,
      });
      if (result.error) {
        const isServerOrNetwork =
          (result.error as { status?: number })?.status !== undefined &&
          (result.error as { status?: number }).status! >= 500;
        setLoginError(
          isServerOrNetwork
            ? "Cannot reach the database right now. Check your internet connection and try again."
            : result.error.message || "Invalid doctor email or password."
        );
        return;
      }
      const nextSession = await authClient.getSession();
      const user = nextSession?.data?.user as { role?: string; doctorId?: string | null; id?: string } | undefined;
      if (!user || user.role !== "doctor") {
        await signOut();
        setLoginError("Please sign in with a Doctor account.");
        return;
      }
      const targetId = user.doctorId || user.id || "";
      setDoctorSessionId(targetId);
      setLoggedInDoctorId(targetId);
      setSelectedDoctorId(targetId);
      setLoginPassword("");
    } catch {
      setLoginError("Unable to sign in right now. Please try again.");
    }
  };

  const handleDoctorLogout = async () => {
    setSigningOut(true);
    setDoctorSessionId(null);
    setLoggedInDoctorId(null);
    setLoginUsername("");
    setLoginPassword("");
    await signOut().catch(() => {});
    window.location.replace("/doctor");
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
        avatarUrl: d.avatarUrl ?? null,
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

  // Backfill any previously saved localStorage photo to Neon automatically when missing in DB
  const autoSyncedAvatarRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!isLiveBackend || userRole !== "doctor" || !matchedDoctor) return;
    if (matchedDoctor.avatarUrl || autoSyncedAvatarRef.current.has(matchedDoctor.id)) return;
    const cached = loadDoctorAvatars();
    const localPhoto =
      cached[matchedDoctor.id] ||
      cached[`name:${matchedDoctor.name.trim().toLowerCase()}`];
    if (!localPhoto) return;
    autoSyncedAvatarRef.current.add(matchedDoctor.id);
    fetch("/api/doctors", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        doctorId: matchedDoctor.id,
        avatarUrl: localPhoto,
      }),
    })
      .then((res) => (res.ok ? refresh() : null))
      .catch(() => {});
  }, [isLiveBackend, userRole, matchedDoctor, refresh]);

  const liveCurrent = useMemo(() => {
    if (snapshot?.activeCalls && snapshot.activeCalls.length > 0) {
      const match = snapshot.activeCalls.find((t) => t.doctorId === activeDoctor.id);
      if (match) return mapTokenToDoctorItem(match);
    }
    if (isLiveBackend) return null;
    return currentPatient;
  }, [snapshot, isLiveBackend, activeDoctor.id, currentPatient]);

  const liveUpNext = useMemo(() => {
    const rank = (p?: TokenPriority) =>
      p === "emergency" ? 0 : p === "priority" ? 1 : 2;
    if (snapshot?.waitingTokens && snapshot.waitingTokens.length > 0) {
      const filtered = snapshot.waitingTokens.filter(
        (t) => !t.doctorId || t.doctorId === activeDoctor.id
      );
      return filtered
        .map(mapTokenToDoctorItem)
        .sort((a, b) => rank(a.priority) - rank(b.priority));
    }
    if (isLiveBackend) return [];
    return [...upNextList].sort((a, b) => rank(a.priority) - rank(b.priority));
  }, [snapshot, isLiveBackend, activeDoctor.id, upNextList]);

  const priorityWaitingItems = useMemo(
    () =>
      liveUpNext.filter(
        (item) => item.priority === "emergency" || item.priority === "priority"
      ),
    [liveUpNext]
  );

  useEffect(() => {
    if (!isLiveBackend || !snapshot?.waitingTokens) return;
    const doctorWaiting = snapshot.waitingTokens.filter(
      (t) => !t.doctorId || t.doctorId === activeDoctor.id
    );
    const prevMap = seenPriorityRef.current;
    const nextMap = new Map<number, TokenPriority>();
    const newlyPromoted: PriorityAlertItem[] = [];

    for (const t of doctorWaiting) {
      nextMap.set(t.id, t.priority);
      const prevPriority = prevMap.get(t.id);
      const isHigh = t.priority === "priority" || t.priority === "emergency";
      if (priorityInitRef.current && isHigh && prevPriority !== t.priority) {
        newlyPromoted.push({
          id: `${t.id}-${t.priority}-${Date.now()}`,
          tokenNumber: t.tokenNumber,
          patientName: t.patientName,
          priority: t.priority as "priority" | "emergency",
          timeLabel: formatClinicTime(getInternetClientNow()),
          unread: true,
        });
      }
    }

    seenPriorityRef.current = nextMap;
    if (!priorityInitRef.current) {
      priorityInitRef.current = true;
      return;
    }

    if (newlyPromoted.length > 0) {
      setPriorityAlerts((prev) => [...newlyPromoted, ...prev].slice(0, 10));
      const first = newlyPromoted[0];
      showToast(
        `Reception marked ${first.tokenNumber} (${first.patientName}) as ${
          first.priority === "emergency"
            ? "Critical · Severe Condition"
            : "Clinical / Geriatric Priority"
        }.`
      );
    }
  }, [isLiveBackend, snapshot?.waitingTokens, activeDoctor.id]);

  const [optimisticStatus, setOptimisticStatus] = useState<DoctorStatus | null>(null);
  useEffect(() => {
    if (optimisticStatus && activeDoctor.status === optimisticStatus) {
      setOptimisticStatus(null);
    }
  }, [activeDoctor.status, optimisticStatus]);

  const effectiveStatus = optimisticStatus ?? activeDoctor.status;
  const pausedState = snapshot?.doctors
    ? effectiveStatus === "break"
    : isPaused;

  const offDutyState = effectiveStatus === "offline";

  const handleToggleDuty = async () => {
    if (busy) return;
    setBusy(true);
    setCallError(null);
    const nextStatus: DoctorStatus = offDutyState ? "active" : "offline";
    // Flip UI in 0ms so the spring toggle glides instantly
    setOptimisticStatus(nextStatus);
    try {
      if (snapshot?.doctors && snapshot.doctors.length > 0) {
        const res = await fetch("/api/doctors", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ doctorId: activeDoctor.id, status: nextStatus }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Could not update duty status.");
        }
        // Let SSE push the update (coalesced fallback refresh won't block UI/busy)
        void refresh();
      } else {
        setPortalDoctors((prev) =>
          prev.map((d) => (d.id === activeDoctor.id ? { ...d, status: nextStatus } : d))
        );
        setOptimisticStatus(null);
      }
      showToast(
        nextStatus === "offline"
          ? `${activeDoctor.name} is now Off Duty — patient token booking closed.`
          : `${activeDoctor.name} is now On Duty — accepting patient tokens.`
      );
    } catch (err) {
      setOptimisticStatus(null);
      setCallError(err instanceof Error ? err.message : "Could not update duty status.");
    } finally {
      setBusy(false);
    }
  };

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
    if (offDutyState) {
      setCallError("You are currently Off Duty. Switch to On Duty before calling patients.");
      return;
    }
    if (pausedState) {
      setCallError("Queue is paused. Resume the queue before calling the next patient.");
      return;
    }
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
    if (offDutyState) {
      setCallError("You are currently Off Duty. Switch to On Duty before calling patients.");
      return;
    }
    if (pausedState) {
      setCallError("Queue is paused. Resume the queue before calling patients.");
      return;
    }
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

  const todayAttendedRows: DoctorQueueItem[] = useMemo(() => {
    if (isLiveBackend && snapshot) {
      return snapshot.tokens
        .filter((t) => t.doctorId === activeDoctor.id && t.status === "completed")
        .map((t) => ({
          id: t.id,
          tokenNumber: t.tokenNumber,
          patientName: t.patientName,
          ageLabel: t.patientAge ? `${t.patientAge} years` : "—",
          genderLabel: t.patientGender || "Patient",
          tagLabel:
            t.priority === "priority" || t.priority === "emergency"
              ? "Senior Priority"
              : t.patientType === "existing"
                ? "Follow-up"
                : "Routine",
          reason: t.reason || "General consultation",
          startedAt: t.servingAt || t.calledAt
            ? formatClinicTime(t.servingAt || t.calledAt!)
            : "—",
          completedAt: t.completedAt
            ? formatClinicTime(t.completedAt)
            : "Today",
          note: t.note ?? undefined,
          dateIso: getLocalDateIso(t.completedAt || t.createdAt),
        }));
    }
    return completedList;
  }, [isLiveBackend, snapshot, activeDoctor.id, completedList]);

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        const src = reader.result;
        const probe = new Image();
        probe.onload = () => {
          setAvatarDims({ w: probe.naturalWidth, h: probe.naturalHeight });
          setPendingAvatarPreview(src);
          setAvatarZoom(1.2);
          setAvatarOffsetX(0);
          setAvatarOffsetY(0);
        };
        probe.src = src;
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const getAvatarBounds = (circleSize: number, zoom: number) => {
    if (!avatarDims) return { drawW: circleSize * zoom, drawH: circleSize * zoom, maxX: 0, maxY: 0 };
    const baseScale = Math.max(circleSize / avatarDims.w, circleSize / avatarDims.h);
    const drawW = avatarDims.w * baseScale * zoom;
    const drawH = avatarDims.h * baseScale * zoom;
    return {
      drawW,
      drawH,
      maxX: Math.max(0, (drawW - circleSize) / 2),
      maxY: Math.max(0, (drawH - circleSize) / 2),
    };
  };

  const handleConfirmAvatarSave = () => {
    if (!pendingAvatarPreview) return;
    const img = new Image();
    img.onload = async () => {
      const size = 240;
      const previewSize = 148;
      const ratio = size / previewSize;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const scaleCover = Math.max(size / img.width, size / img.height);
      const drawW = img.width * scaleCover * avatarZoom;
      const drawH = img.height * scaleCover * avatarZoom;
      const maxX = Math.max(0, (drawW - size) / 2);
      const maxY = Math.max(0, (drawH - size) / 2);
      const clampedOffsetX = Math.max(-maxX, Math.min(maxX, avatarOffsetX * ratio));
      const clampedOffsetY = Math.max(-maxY, Math.min(maxY, avatarOffsetY * ratio));
      const dx = (size - drawW) / 2 + clampedOffsetX;
      const dy = (size - drawH) / 2 + clampedOffsetY;
      ctx.fillStyle = "#EEF6FF";
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(img, dx, dy, drawW, drawH);
      const croppedUrl = canvas.toDataURL("image/jpeg", 0.88);
      saveDoctorAvatar(activeDoctor.id, activeDoctor.name, croppedUrl);
      if (isLiveBackend) {
        try {
          const res = await fetch("/api/doctors", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              doctorId: activeDoctor.id,
              avatarUrl: croppedUrl,
            }),
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            setCallError(errData.error || "Saved locally, but could not sync photo to database.");
            setPendingAvatarPreview(null);
            setProfilePhotoModalOpen(false);
            return;
          }
          await refresh();
        } catch {
          setCallError("Saved locally, but network error prevented database sync.");
          setPendingAvatarPreview(null);
          setProfilePhotoModalOpen(false);
          return;
        }
      }
      setPendingAvatarPreview(null);
      setProfilePhotoModalOpen(false);
      showToast("Profile picture saved (synced to Admin & Patient Booking).");
    };
    img.src = pendingAvatarPreview;
  };

  const handleRecallPastPatient = async (item: DoctorQueueItem) => {
    if (busy) return;
    if (offDutyState) {
      setCallError("You are currently Off Duty. Switch to On Duty before recalling a patient.");
      return;
    }
    if (pausedState) {
      setCallError("Queue is paused. Resume the queue before recalling a patient.");
      return;
    }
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
          throw new Error(data.error || "Could not recall this patient.");
        }
        await refresh();
      } else {
        setCurrentPatient({
          ...item,
          startedAt: new Date().toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit",
          }),
        });
        setCompletedList((prev) => prev.filter((x) => x.id !== item.id));
      }
      setReportsOpen(false);
      setActiveTab("doctor");
      showToast(`Recalled ${item.tokenNumber} (${item.patientName}) back to ${activeDoctor.cabin}.`);
    } catch (err) {
      setCallError(err instanceof Error ? err.message : "Recall failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePause = async () => {
    if (busy) return;
    setBusy(true);
    setCallError(null);
    const nextStatus: DoctorStatus = pausedState ? "active" : "break";
    // Flip UI in 0ms for instant pause/resume feel
    setOptimisticStatus(nextStatus);
    try {
      if (snapshot?.doctors && snapshot.doctors.length > 0) {
        if (nextStatus === "break") {
          // Run completing current patient and setting break status in parallel
          const requests: Promise<Response>[] = [
            fetch("/api/doctors", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ doctorId: activeDoctor.id, status: nextStatus }),
            }),
          ];
          if (liveCurrent) {
            requests.push(
              fetch(`/api/tokens/${liveCurrent.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "complete",
                  doctorId: activeDoctor.id,
                  note: clinicalNote.trim() || undefined,
                }),
              })
            );
            setClinicalNote("");
          }
          await Promise.all(requests);
        } else {
          const res = await fetch("/api/doctors", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ doctorId: activeDoctor.id, status: nextStatus }),
          });
          if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            throw new Error(data.error || "Could not resume queue.");
          }
          // Fire call-next immediately without blocking the status unlock
          void fetch(`/api/doctors/${encodeURIComponent(activeDoctor.id)}/call-next`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ completeCurrent: false }),
          })
            .then(() => refresh())
            .catch(() => {});
        }
        // Non-blocking fallback refresh (coalesced with SSE in useQueueStream)
        void refresh();
      } else {
        if (nextStatus === "break") {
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
            setCurrentPatient(null);
            setClinicalNote("");
          }
          setIsPaused(true);
          syncDemoQueueToDisplay(null, upNextList, true);
        } else {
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
          setIsPaused(false);
          syncDemoQueueToDisplay(nextCurrent, rest, false);
        }
        setOptimisticStatus(null);
      }
      showToast(
        nextStatus === "break"
          ? `Current visit finished & queue paused for ${activeDoctor.name}.`
          : `Queue resumed — next patient called for ${activeDoctor.name}.`
      );
    } catch (err) {
      setOptimisticStatus(null);
      setCallError(err instanceof Error ? err.message : "Could not update queue status.");
    } finally {
      setBusy(false);
    }
  };

  const handleRecallCurrent = async () => {
    if (!liveCurrent || busy) return;
    if (offDutyState) {
      setCallError("You are currently Off Duty. Switch to On Duty before recalling a patient.");
      return;
    }
    if (pausedState) {
      setCallError("Queue is paused. Resume the queue before recalling a patient.");
      return;
    }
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

  const buildDoctorPdfPayload = (mode: "daily" | "monthly") => {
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
              dateIso: getLocalDateIso(t.completedAt || t.createdAt),
              startedAt:
                t.servingAt || t.calledAt
                  ? formatClinicTime(t.servingAt || t.calledAt!)
                  : "—",
              completedAt: t.completedAt
                ? formatClinicTime(t.completedAt)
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
        : completedList.map((r) => ({ ...r, dateIso: r.dateIso || getLocalDateIso(), waitMin: 12 }));

    const filtered = sourceRows.filter((r) => {
      if (mode === "monthly") return r.dateIso.startsWith(fromDate.slice(0, 7));
      return r.dateIso >= fromDate && r.dateIso <= toDate;
    });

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

    const periodTitle =
      reportPeriodMode === "custom"
        ? "Custom Range Report"
        : mode === "daily"
          ? "Daily Report"
          : "Monthly Report";

    return {
      filtered,
      pdfRows,
      filename: `medcueq-${activeDoctor.prefix.toLowerCase()}-${reportPeriodMode}-${fromDate}`,
      title: `${activeDoctor.name} - ${periodTitle}`,
      subtitle: `Period: ${fromDate} to ${toDate} | Records: ${pdfRows.length}`,
    };
  };

  const handlePreviewPdf = async (mode: "daily" | "monthly") => {
    const { title, subtitle, pdfRows } = buildDoctorPdfPayload(mode);
    const blob = await generateBrandedPdfBlob(title, subtitle, pdfRows);
    const url = URL.createObjectURL(blob);
    setPdfPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
  };

  const handleExportCsv = async (mode: "daily" | "monthly", format: "csv" | "pdf" = "csv") => {
    const { filtered, pdfRows, filename, title, subtitle } = buildDoctorPdfPayload(mode);

    if (format === "pdf") {
      await downloadPdfReport(filename, title, subtitle, pdfRows);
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
              <span>Sign In to Doctor Portal</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (unlinkedDoctorAccount) {
    return (
      <div
        className="min-h-dvh w-full text-[var(--text-primary)] flex items-center justify-center p-4"
        style={{
          backgroundImage: "url('/images/mint-healthcare-bg-desktop.webp')",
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
          <nav className="relative space-y-1.5">
            {(
              [
                { key: "queue", label: "Queue Console", Icon: LayoutGrid },
                { key: "doctor", label: "Doctor View", Icon: Stethoscope },
                { key: "reports", label: "Download Report", Icon: FileText },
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
                      layoutId="doctor-sidebar-active-pill"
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
        </div>

        {/* Sidebar Footer */}
        <div className="space-y-2 pt-3 border-t border-[#E6F0FA]">
          <button
            type="button"
            onClick={() => {
              setPendingAvatarPreview(null);
              setProfilePhotoModalOpen(true);
            }}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#F5FAFF] border border-[#DCEAF7] hover:bg-[#EAF4FF] transition-colors text-start cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <StaffAvatar
                id={activeDoctor.id}
                name={activeDoctor.name}
                avatarUrl={activeDoctor.avatarUrl}
                size={24}
              />
              <span className="text-[12px] font-semibold text-[var(--text-primary)] truncate">
                Profile Picture
              </span>
            </div>
            <Camera className="w-3.5 h-3.5 text-[var(--text-brand)] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setSignOutConfirmOpen(true)}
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
            <ChevronRight className="w-3.5 h-3.5 text-[#E11D48] shrink-0" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 px-5 xl:px-7 py-6 flex flex-col gap-6">
        {/* Tablet Portrait & Mobile Navigation Pill Bar (< md) */}
        <nav
          aria-label="Doctor mobile navigation"
          className="md:hidden flex items-center gap-2 overflow-x-auto pb-1"
        >
          {(
            [
              { key: "queue", label: "Queue Console" },
              { key: "doctor", label: "Doctor View" },
              { key: "reports", label: "Reports" },
            ] as const
          ).map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={`mob-${item.key}`}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
                  active
                    ? "text-[var(--text-on-primary)]"
                    : "border border-[var(--border-alpha)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="doctor-mobile-active-pill"
                    transition={
                      prefersReduced
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 420, damping: 36, mass: 0.8 }
                    }
                    className="absolute inset-0 rounded-full bg-[var(--bg-primary)]"
                  />
                )}
                {item.key === "reports" && (
                  <FileText className="relative z-10 w-3.5 h-3.5" />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Top Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 py-1.5">
          <div className="flex items-center gap-3.5 min-w-0">
            <StaffAvatar
              id={activeDoctor.id}
              name={activeDoctor.name}
              avatarUrl={activeDoctor.avatarUrl}
              size={40}
              status={offDutyState ? "offline" : pausedState ? "break" : "active"}
            />
            <div className="min-w-0">
              <h1 className="text-[22px] xl:text-[24px] font-extrabold text-[var(--text-primary)] tracking-tight leading-tight truncate">
                {activeTab === "queue"
                  ? `Queue Console — ${activeDoctor.name}`
                  : `Hey, ${activeDoctor.name}`}
              </h1>
              <p className="text-[13px] text-[#5B7493] font-medium truncate">
                {offDutyState
                  ? `${activeDoctor.cabin} · Off Duty — patient token booking is closed.`
                  : pausedState
                    ? `${activeDoctor.cabin} · Queue is paused — click Resume Queue when ready.`
                    : `${activeDoctor.cabin} · Ready for your patient consultation.`}
              </p>
              {activeTab === "doctor" && (
                !snapshot ? (
                  <div className="mt-1.5 h-5 w-52 rounded-full bg-[#E6F0FA] animate-pulse" aria-hidden="true" />
                ) : (() => {
                  const docLive = snapshot.doctors.find((d) => d.id === activeDoctor.id);
                  const targetMin = docLive?.avgConsultMin ?? 10;
                  const doneTokens = snapshot.tokens.filter(
                    (t) =>
                      t.doctorId === activeDoctor.id &&
                      t.status === "completed" &&
                      t.servingAt &&
                      t.completedAt
                  );
                  const avgConsultMin =
                    doneTokens.length > 0
                      ? Math.max(
                          1,
                          Math.round(
                            doneTokens.reduce((sum, t) => {
                              const ms =
                                new Date(t.completedAt!).getTime() -
                                new Date(t.servingAt!).getTime();
                              return sum + (ms > 0 ? ms / 60000 : targetMin);
                            }, 0) / doneTokens.length
                          )
                        )
                      : targetMin;
                  const behind = doneTokens.length > 0 && avgConsultMin > targetMin + 2;
                  return (
                    <div className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF4FF] border border-[#CFE4FB] px-2.5 py-0.5 text-[var(--text-brand)] tabular-nums">
                        {completedList.length} served · {liveUpNext.length} remaining
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 tabular-nums ${
                          behind
                            ? "bg-[#FEF7E2] border-[#F5DFA1] text-[#92400E]"
                            : "bg-[#E7F8F3] border-[#BDECE2] text-[#0D5B4E]"
                        }`}
                      >
                        Pace: {avgConsultMin}m avg (target {targetMin}m)
                      </span>
                    </div>
                  );
                })()
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0 relative">
            {/* Unified Duty & Queue Control Dock */}
            {activeTab === "doctor" && (
              <div className="inline-flex items-center gap-1 rounded-2xl border border-[#DCEAF7] bg-white/95 p-1 shadow-[0_2px_10px_rgba(23,54,93,0.06)]">
                {/* On Duty / Off Duty Switch */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={!offDutyState}
                  disabled={busy}
                  onClick={handleToggleDuty}
                  title={offDutyState ? "Switch to On Duty to accept tokens" : "Switch to Off Duty to stop new bookings"}
                  className={`inline-flex h-[34px] items-center gap-2 rounded-xl px-3 text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                    offDutyState
                      ? "text-[#BE123C] hover:bg-[#FFF1F2]"
                      : "text-[#0D5B4E] hover:bg-[#E7F8F3]"
                  }`}
                >
                  <span>{offDutyState ? "Off Duty" : "On Duty"}</span>
                  <span
                    aria-hidden="true"
                    className={`relative inline-flex h-[20px] w-9 shrink-0 items-center rounded-full p-[2px] transition-colors duration-200 ${
                      offDutyState ? "bg-[#BE123C]" : "bg-[#13A47B]"
                    }`}
                  >
                    <motion.span
                      initial={false}
                      animate={{ x: offDutyState ? 0 : 16 }}
                      transition={
                        prefersReduced
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 520, damping: 32, mass: 0.65 }
                      }
                      className="h-[16px] w-[16px] rounded-full bg-white shadow-[0_1px_4px_rgba(0,0,0,0.22)]"
                    />
                  </span>
                </button>

                <span aria-hidden="true" className="h-5 w-px bg-[#E2EEF9]" />

                {/* Pause / Resume Queue Action */}
                <motion.button
                  type="button"
                  disabled={busy || offDutyState}
                  onClick={handleTogglePause}
                  whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                  className={`inline-flex h-[34px] items-center gap-1.5 rounded-xl px-3 text-[12px] font-bold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                    pausedState
                      ? "bg-[#D8F7EE] text-[#0D5B4E] hover:bg-[#C3F0E3]"
                      : "text-[#9A6500] hover:bg-[#FEF7E2]"
                  }`}
                >
                  {pausedState ? (
                    <>
                      <motion.span
                        animate={prefersReduced ? undefined : { scale: [1, 1.18, 1] }}
                        transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
                        className="inline-flex items-center"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                      </motion.span>
                      <span>Resume Queue</span>
                    </>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause Queue</span>
                    </>
                  )}
                </motion.button>
              </div>
            )}

            {activeTab === "doctor" && (
              <motion.button
                type="button"
                disabled={busy || offDutyState || pausedState || !liveCurrent}
                whileTap={prefersReduced ? undefined : { scale: 0.97 }}
                onClick={() => setRecallConfirmOpen(true)}
                title={!liveCurrent ? "No active patient to recall" : "Recall current patient"}
                className="inline-flex h-[42px] items-center gap-1.5 rounded-xl border border-[#DCEAF7] bg-white/95 px-3.5 text-[12px] font-bold text-[var(--text-brand)] shadow-[0_2px_8px_rgba(23,54,93,0.04)] hover:bg-[#EEF6FF] hover:border-[#C4DFFD] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Bell aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Recall</span>
              </motion.button>
            )}
            {lastCompleted && (
              <button
                type="button"
                disabled={busy}
                onClick={handleUndoLastComplete}
                className="inline-flex h-[42px] items-center gap-1.5 rounded-xl border border-[#F5DFA1] bg-[#FEF7E2] px-3.5 text-[12px] font-bold text-[#9A6500] hover:bg-[#FCEEC5] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span className="tabular-nums">
                  Undo {lastCompleted.tokenNumber} · {undoSecondsLeft}s
                </span>
              </button>
            )}

            <span aria-hidden="true" className="hidden sm:block h-6 w-px bg-[#D4E6F7]" />

            <div className="flex items-center rounded-full bg-white/95 border border-[#DCEAF7] px-2.5 py-1.5 shadow-sm">
              <ConnectionStatusPill connected={connected || !snapshot?.doctors?.length} />
            </div>

            <div className="flex items-center gap-2 rounded-full bg-white/95 border border-[#DCEAF7] px-3.5 py-1.5 shadow-sm text-[12.5px] font-semibold">
              <Clock className="w-3.5 h-3.5 text-[var(--text-brand)] shrink-0" />
              <span className="tabular-nums text-[var(--text-brand)] font-bold min-w-[82px] whitespace-nowrap">
                {liveClock.toLocaleTimeString("en-US", {
                  timeZone: "Asia/Kolkata",
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                  hour12: true,
                })}
              </span>
              <span aria-hidden="true" className="text-[#C4D6EA]">|</span>
              <span className="tabular-nums text-[#355273] whitespace-nowrap">
                {liveClock.toLocaleDateString("en-GB", {
                  timeZone: "Asia/Kolkata",
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setNotificationsOpen((o) => !o);
                setPriorityAlerts((prev) =>
                  prev.map((a) => (a.unread ? { ...a, unread: false } : a))
                );
              }}
              aria-label="Notifications"
              className="w-[42px] h-[42px] rounded-xl bg-white/95 border border-[#DCEAF7] shadow-[0_2px_8px_rgba(23,54,93,0.04)] flex items-center justify-center text-[#355273] hover:bg-[#F3F9FF] transition-colors relative cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {(() => {
                const unreadCount = priorityAlerts.filter((a) => a.unread).length;
                const badgeCount = unreadCount > 0 ? unreadCount : priorityWaitingItems.length;
                if (badgeCount <= 0) return null;
                return (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#E11D48] text-white text-[10px] font-extrabold flex items-center justify-center absolute -top-1 -right-1 tabular-nums shadow-xs">
                    {badgeCount}
                  </span>
                );
              })()}
            </button>

            <AnimatePresence>
              {notificationsOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setNotificationsOpen(false)}
                    aria-hidden="true"
                  />
                  <motion.div
                    initial={prefersReduced ? false : { opacity: 0, y: -6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.97 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute right-0 top-full mt-2 w-80 rounded-2xl bg-[var(--bg-surface)]/95 backdrop-blur-xl border border-[#DCEAF7] shadow-[0_18px_40px_rgba(13,35,64,0.14)] p-3.5 z-40 origin-top-right"
                  >
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-[13px] font-extrabold text-[var(--text-primary)]">
                        Priority Alerts
                      </span>
                      <div className="flex items-center gap-2.5">
                        {priorityAlerts.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setPriorityAlerts([])}
                            className="text-[11px] font-semibold text-[var(--text-brand)] hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setNotificationsOpen(false)}
                          aria-label="Close alerts"
                          className="w-6 h-6 rounded-full bg-[#F3F8FE] hover:bg-[#E5F0FB] text-[#355273] flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="space-y-2 text-[12px] max-h-72 overflow-y-auto pe-0.5 no-scrollbar">
                      {priorityAlerts.map((alert) => (
                        <div
                          key={alert.id}
                          className={`rounded-xl border px-3 py-2 ${
                            alert.priority === "emergency"
                              ? "bg-[#FFF1F2] border-[#FECDD3] text-[#9F1239]"
                              : "bg-[#FEF7E2] border-[#F5DFA1] text-[#92400E]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold">
                              {alert.tokenNumber} ·{" "}
                              {alert.priority === "emergency"
                                ? "Critical · Severe Condition"
                                : "Clinical / Geriatric Priority"}
                            </span>
                            <span className="text-[10.5px] opacity-80 tabular-nums">
                              {alert.timeLabel}
                            </span>
                          </div>
                          <p className="mt-0.5 font-medium">
                            {alert.patientName} updated by Reception.
                          </p>
                        </div>
                      ))}

                      {priorityWaitingItems.length > 0 ? (
                        priorityWaitingItems.map((item) => (
                          <div
                            key={`pq-${item.id}`}
                            className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 ${
                              item.priority === "emergency"
                                ? "bg-[#FFF1F2] border-[#FECDD3] text-[#9F1239]"
                                : "bg-[#E6F8F4] border-[#BDECE2] text-[#0D5B4E]"
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="font-bold truncate">
                                {item.tokenNumber} ({item.patientName})
                              </p>
                              <p className="text-[11px] opacity-90">
                                {item.tagLabel} · Waiting in queue
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={busy || offDutyState || pausedState}
                              onClick={() => {
                                setNotificationsOpen(false);
                                handleCallSpecific(item);
                              }}
                              className="shrink-0 rounded-lg bg-[var(--bg-primary)] hover:bg-[#0A63C9] disabled:opacity-45 text-white px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                            >
                              Call
                            </button>
                          </div>
                        ))
                      ) : priorityAlerts.length === 0 ? (
                        <div className="rounded-xl bg-[#F4F9FF] border border-[#DCEAF7] px-3 py-2.5 text-[#5B7493]">
                          No priority patients waiting right now.
                        </div>
                      ) : null}
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        </header>

        {callError && (
          <div
            key={callError}
            role="alert"
            className="animate-soft-shake flex items-center justify-between gap-3 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-2.5 text-[13px] font-semibold text-[#BE123C]"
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

        {/* Center Workspace: Doctor View vs Queue Console vs Reports */}
        <motion.div
          key={activeTab}
          initial={prefersReduced ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="flex-1 flex flex-col gap-4 min-h-0"
        >
        {activeTab === "reports" ? (
          <section className="flex-1 flex flex-col gap-4">
            {/* Header Actions + Filter Bar */}
            <div className="overflow-hidden rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_12px_30px_rgba(23,54,93,0.07)]">
              <div
                className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-white"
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
                      Patient Reports &amp; Consultation Log
                    </h2>
                    <p className="text-[12.5px] text-white/90 font-medium">
                      Review attended consultations for {activeDoctor.name} and export PDF or CSV.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      handlePreviewPdf(
                        reportPeriodMode === "monthly" ? "monthly" : "daily"
                      )
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/15 hover:bg-white/25 text-white px-4 py-2 text-[13px] font-bold backdrop-blur-xs transition-colors cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                    <span>Preview PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleExportCsv(
                        reportPeriodMode === "monthly" ? "monthly" : "daily",
                        "pdf"
                      )
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-white/40 bg-white/95 hover:bg-white text-[#0A67DB] px-4 py-2 text-[13px] font-bold shadow-xs transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Export PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleExportCsv(
                        reportPeriodMode === "monthly" ? "monthly" : "daily",
                        "csv"
                      )
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-[#0D5B4E] hover:bg-[#0A4A3F] text-white px-4 py-2 text-[13px] font-bold shadow-sm transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-[#F6FAFE] border-t border-[#DCEAF7]">
                <div className="relative inline-flex rounded-xl bg-white border border-[#DCEAF7] p-1 gap-1 shadow-2xs">
                  {(
                    [
                      { key: "daily", label: "Daily" },
                      { key: "monthly", label: "Monthly" },
                      { key: "custom", label: "Custom Date Range" },
                    ] as const
                  ).map((opt) => {
                    const active = reportPeriodMode === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => {
                          setReportPeriodMode(opt.key);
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
                            layoutId="doctor-report-period-pill"
                            transition={
                              prefersReduced
                                ? { duration: 0 }
                                : { type: "spring", stiffness: 440, damping: 36, mass: 0.75 }
                            }
                            className="absolute inset-0 rounded-lg bg-[#E7F8F3] border border-[#BDECE2]"
                          />
                        )}
                        <span className="relative z-10">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {reportPeriodMode === "custom" ? (
                    <>
                      <input
                        type="date"
                        value={fromDate}
                        onChange={(e) => setFromDate(e.target.value)}
                        className="rounded-xl border border-[#DCEAF7] bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[var(--text-primary)]"
                      />
                      <span className="text-[12px] font-bold text-[#5B7493]">to</span>
                      <input
                        type="date"
                        value={toDate}
                        onChange={(e) => setToDate(e.target.value)}
                        className="rounded-xl border border-[#DCEAF7] bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[var(--text-primary)]"
                      />
                    </>
                  ) : (
                    <div className="inline-flex items-center gap-2 rounded-xl border border-[#DCEAF7] bg-white px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--text-primary)]">
                      <Calendar className="w-3.5 h-3.5 text-[var(--text-brand)]" />
                      <span className="tabular-nums">
                        {reportPeriodMode === "daily" ? fromDate : `${fromDate.slice(0, 7)} (Full Month)`}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 2-Column Body: Calendar + Summary & Table */}
            {(() => {
              const filteredReportItems = todayAttendedRows.filter((row) => {
                const d = row.dateIso || getLocalDateIso();
                if (reportPeriodMode === "monthly") {
                  return d.startsWith(fromDate.slice(0, 7));
                }
                return d >= fromDate && d <= toDate;
              });
              const activeMonthPrefix = fromDate.slice(0, 7);
              const [yr, mo] = activeMonthPrefix.split("-").map(Number);
              const daysInMonth = new Date(yr || 2026, mo || 12, 0).getDate();
              const firstWeekday = (new Date(yr || 2026, (mo || 12) - 1, 1).getDay() + 6) % 7;
              const attendedDates = new Set(
                todayAttendedRows.map((r) => r.dateIso || getLocalDateIso())
              );

              return (
                <div className="grid grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)] gap-4 flex-1 min-h-0 items-stretch">
                  {/* Left: Attendance Calendar */}
                  <div className="self-start rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_10px_26px_rgba(23,54,93,0.05)] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[15px] font-extrabold text-[var(--text-primary)]">
                        Attendance Calendar
                      </h3>
                      <span className="text-[12px] font-bold text-[#5B7493] tabular-nums">
                        {new Date(`${activeMonthPrefix}-01T00:00:00`).toLocaleDateString("en-US", {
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
                        const hasVisits = attendedDates.has(iso);
                        const isSelected = iso >= fromDate && iso <= toDate;
                        const isToday = iso === getLocalDateIso();
                        return (
                          <button
                            key={iso}
                            type="button"
                            onClick={() => {
                              setReportPeriodMode("daily");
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

                  {/* Right: Summary + Table */}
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
                      <div className="space-y-1">
                        <h3 className="text-[17px] font-extrabold text-[#135D4E]">
                          Consultation Summary
                        </h3>
                        <p className="text-[12.5px] text-[#3E7064]">
                          {activeDoctor.name} ({activeDoctor.cabin}) · {reportPeriodMode === "daily" ? fromDate : reportPeriodMode === "monthly" ? activeMonthPrefix : `${fromDate} → ${toDate}`}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="rounded-xl bg-white/85 border border-[#CFE9E0] px-4 py-2 min-w-[92px]">
                          <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#3E7064]">
                            Attended
                          </p>
                          <p className="text-[24px] font-black text-[#0D5B4E] tabular-nums leading-tight">
                            {filteredReportItems.length}
                          </p>
                        </div>
                        <div className="rounded-xl bg-white/85 border border-[#DCEAF7] px-4 py-2 min-w-[92px]">
                          <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#476485]">
                            With Notes
                          </p>
                          <p className="text-[24px] font-black text-[#17365D] tabular-nums leading-tight">
                            {filteredReportItems.filter((r) => Boolean(r.note)).length}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex-1 min-h-[520px] flex flex-col rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_10px_26px_rgba(23,54,93,0.05)] p-5 overflow-hidden">
                      <div className="relative flex-1 min-h-0">
                        <div className="absolute inset-0 overflow-y-auto overflow-x-auto scroll-smooth pe-1">
                        <table className="w-full text-left border-collapse">
                          <thead className="sticky top-0 bg-[#F4F9FF] z-10">
                            <tr className="border-b border-[#DCEAF7] text-[11px] font-bold uppercase tracking-[0.06em] text-[#5B7493]">
                              <th className="py-3 pl-4 pr-3 text-left rounded-tl-xl">Token</th>
                              <th className="py-3 px-3 text-left">Patient</th>
                              <th className="py-3 px-3 text-left">Reason</th>
                              <th className="py-3 px-3 text-left">Date</th>
                              <th className="py-3 px-3 text-left">Completed</th>
                              <th className="py-3 pl-3 pr-4 text-left rounded-tr-xl">Clinical Note</th>
                            </tr>
                          </thead>
                          <tbody className="text-[13px]">
                            {filteredReportItems.length === 0 ? (
                              <tr>
                                <td colSpan={6} className="py-10 text-center text-[#5B7493]">
                                  No attended patients found for this period.
                                </td>
                              </tr>
                            ) : (
                              filteredReportItems.map((row, idx) => (
                                <motion.tr
                                  key={`${row.id}-${row.tokenNumber}-${idx}`}
                                  initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                                  whileInView={{ opacity: 1, y: 0 }}
                                  viewport={{ once: true, amount: 0.1 }}
                                  transition={{ duration: 0.18, delay: Math.min(idx * 0.02, 0.2) }}
                                  className={`hover:bg-[#F7FAFE] transition-colors ${
                                    idx === filteredReportItems.length - 1
                                      ? ""
                                      : "border-b border-[#E8F1FA]"
                                  }`}
                                >
                                  <td className="py-3.5 pl-4 pr-3 align-middle whitespace-nowrap">
                                    <span className="inline-flex items-center justify-center rounded-lg bg-[#EAF4FF] border border-[#D4E7FC] px-2.5 py-0.5 text-[12px] font-extrabold text-[var(--text-brand)] tabular-nums min-w-[60px]">
                                      {row.tokenNumber}
                                    </span>
                                  </td>
                                  <td className="py-3.5 px-3 align-middle font-bold text-[var(--text-primary)]">
                                    {row.patientName}
                                  </td>
                                  <td className="py-3.5 px-3 align-middle text-[#3C5878]">{row.reason}</td>
                                  <td className="py-3.5 px-3 align-middle tabular-nums text-[#355273] font-semibold whitespace-nowrap">
                                    {row.dateIso || getLocalDateIso()}
                                  </td>
                                  <td className="py-3.5 px-3 align-middle tabular-nums text-[#5B7493] whitespace-nowrap">
                                    {row.completedAt || "Today"}
                                  </td>
                                  <td className="py-3.5 pl-3 pr-4 align-middle text-[#5B7493]">
                                    {row.note || "—"}
                                  </td>
                                </motion.tr>
                              ))
                            )}
                          </tbody>
                        </table>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </section>
        ) : activeTab === "queue" ? (
          <section className="flex-1 flex flex-col gap-4">
            {/* Queue KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="rounded-2xl bg-[var(--bg-surface)] border border-[#DCEAF7] px-5 py-4 shadow-sm">
                <p className="text-[12px] font-semibold text-[#5B7493]">In Consultation</p>
                <p className="text-[24px] font-extrabold text-[var(--text-brand)] tabular-nums mt-0.5">
                  {liveCurrent ? liveCurrent.tokenNumber : "None"}
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--bg-surface)] border border-[#DCEAF7] px-5 py-4 shadow-sm">
                <p className="text-[12px] font-semibold text-[#5B7493]">Waiting in Queue</p>
                <p className="text-[24px] font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5">
                  {liveUpNext.length}
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--bg-surface)] border border-[#DCEAF7] px-5 py-4 shadow-sm">
                <p className="text-[12px] font-semibold text-[#5B7493]">Completed Today</p>
                <p className="text-[24px] font-extrabold text-[#13A47B] tabular-nums mt-0.5">
                  {completedList.length}
                </p>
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
                    Search or call any waiting patient directly from the queue.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                  <div className="relative flex-1 sm:flex-none sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#7A93AF]" />
                    <input
                      type="search"
                      value={queueSearch}
                      onChange={(e) => setQueueSearch(e.target.value)}
                      placeholder="Search token or patient…"
                      className="w-full min-h-[38px] rounded-full border border-[#DCEAF7] bg-[#F8FBFE] pl-8.5 pr-3 text-[12.5px] font-medium text-[var(--text-primary)] placeholder:text-[#8CA3BD] focus:outline-none focus:ring-2 focus:ring-[#0E74E8]/30 focus:bg-white transition-colors"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setReportsOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#C4DFFD] bg-[#EEF6FF] hover:bg-[#DCEEFF] text-[var(--text-brand)] text-[13px] font-bold px-3.5 py-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <History className="w-4 h-4" />
                    <span className="tabular-nums">Past Patients ({todayAttendedRows.length})</span>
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
                        onClick={() => {
                          if (offDutyState) {
                            setCallError("You are currently Off Duty. Switch to On Duty before calling patients.");
                            return;
                          }
                          if (pausedState) {
                            setCallError("Queue is paused. Resume the queue before calling patients.");
                            return;
                          }
                          handleCallSpecific(item);
                          setActiveTab("doctor");
                        }}
                        disabled={busy || offDutyState || pausedState}
                        className="mt-1 min-h-[44px] w-full rounded-xl bg-[var(--bg-primary)] hover:bg-[var(--bg-primary-hover)] disabled:opacity-45 disabled:cursor-not-allowed text-[var(--text-on-primary)] px-4 py-2 text-[13px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
                      >
                        Call {item.tokenNumber}
                      </button>
                    </div>
                  ))}
              </div>

              <div className="hidden sm:block rounded-2xl border border-[#DCEAF7] overflow-hidden bg-white">
                <div className="overflow-x-auto no-scrollbar">
                <table className="w-full min-w-[680px] text-start border-collapse">
                  <thead>
                    <tr className="bg-[#F4F9FF] border-b border-[#DCEAF7] text-[11px] font-bold uppercase tracking-[0.06em] text-[#5B7493]">
                      <th className="py-3 pl-5 pr-3">Token</th>
                      <th className="py-3 px-3">Patient</th>
                      <th className="py-3 px-3">Reason</th>
                      <th className="py-3 px-3">Priority</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 pl-3 pr-5 text-end">Action</th>
                    </tr>
                  </thead>
                  <tbody className="text-[13.5px] [&_tr:not(:last-child)]:border-b [&_tr:not(:last-child)]:border-[#E8F1FA]">
                    {liveCurrent &&
                      (!queueSearch.trim() ||
                        liveCurrent.tokenNumber.toLowerCase().includes(queueSearch.toLowerCase()) ||
                        liveCurrent.patientName.toLowerCase().includes(queueSearch.toLowerCase())) && (
                        <tr className="bg-[#EEF6FF]/60">
                          <td className="py-3.5 pl-5 pr-3 font-extrabold text-[var(--text-brand)] tabular-nums whitespace-nowrap">
                            {liveCurrent.tokenNumber}
                          </td>
                          <td className="py-3.5 px-3 font-bold text-[var(--text-primary)]">
                            {liveCurrent.patientName}
                            <span className="block text-[11.5px] font-normal text-[#5B7493]">
                              {liveCurrent.ageLabel} · {liveCurrent.genderLabel}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 text-[#3C5878]">{liveCurrent.reason}</td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span className="rounded-full bg-[#EBF4FE] text-[#17559E] px-2.5 py-0.5 text-[11px] font-bold">
                              {liveCurrent.tagLabel}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span className="rounded-full bg-[#9EF2DA] text-[#0A5344] px-2.5 py-0.5 text-[11px] font-bold">
                              In Consultation
                            </span>
                          </td>
                          <td className="py-3.5 pl-3 pr-5 text-end whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setActiveTab("doctor")}
                              className="min-h-[38px] rounded-xl bg-[var(--text-primary)] text-[var(--text-on-primary)] px-4 py-1.5 text-[12px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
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
                        <tr key={item.id} className="hover:bg-[#F8FBFE] transition-colors">
                          <td className="py-3.5 pl-5 pr-3 font-extrabold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                            {item.tokenNumber}
                          </td>
                          <td className="py-3.5 px-3 font-bold text-[var(--text-primary)]">
                            {item.patientName}
                            <span className="block text-[11.5px] font-normal text-[#5B7493]">
                              {item.ageLabel} · {item.genderLabel}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 text-[#3C5878]">{item.reason}</td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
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
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span className="rounded-full bg-[#EEF4FA] text-[#476485] px-2.5 py-0.5 text-[11px] font-bold">
                              Waiting
                            </span>
                          </td>
                          <td className="py-3.5 pl-3 pr-5 text-end whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                if (offDutyState) {
                                  setCallError("You are currently Off Duty. Switch to On Duty before calling patients.");
                                  return;
                                }
                                if (pausedState) {
                                  setCallError("Queue is paused. Resume the queue before calling patients.");
                                  return;
                                }
                                handleCallSpecific(item);
                                setActiveTab("doctor");
                              }}
                              disabled={busy || offDutyState || pausedState}
                              className="min-h-[38px] rounded-xl bg-[var(--bg-primary)] hover:bg-[var(--bg-primary-hover)] disabled:opacity-45 disabled:cursor-not-allowed text-[var(--text-on-primary)] px-4 py-1.5 text-[12px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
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
                <div className="w-12 h-12 rounded-2xl overflow-hidden bg-white border-2 border-white/40 shadow-sm shrink-0">
                  <img
                    src="/images/patient-avatar.jpg"
                    alt="Current patient"
                    className="w-full h-full object-cover"
                  />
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
                  {liveCurrent && (liveCurrent.priority === "emergency" || liveCurrent.priority === "priority") && (
                    <div
                      className={`mt-2 inline-flex flex-wrap items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-bold ${
                        liveCurrent.priority === "emergency"
                          ? "bg-[#FFF1F2] border-[#FECDD3] text-[#BE123C]"
                          : "bg-[#FEF7E2] border-[#F5DFA1] text-[#92400E]"
                      }`}
                    >
                      <span>{liveCurrent.tagLabel}</span>
                      {liveCurrent.urgencyNote && (
                        <span className="font-semibold">· {liveCurrent.urgencyNote}</span>
                      )}
                    </div>
                  )}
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
                  disabled={busy || offDutyState || pausedState || (!liveCurrent && liveUpNext.length === 0)}
                  onClick={handleCompleteAndCallNext}
                  className="w-full h-[48px] rounded-2xl text-[var(--text-on-primary)] font-bold text-[15px] shadow-[0_10px_24px_rgba(14,116,232,0.28)] hover:brightness-105 active:scale-[0.99] transition-all flex items-center justify-center gap-2.5 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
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

          {/* Right: Up Next in Queue (Scrollable / Swipeable All Patients) */}
          <motion.section
            initial={prefersReduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.05 }}
            className="min-w-0 h-full rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_12px_30px_rgba(23,54,93,0.06)] p-4 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-[var(--text-brand)]" />
                <h2 className="text-[17px] font-extrabold text-[var(--text-primary)]">
                  Up Next in Queue
                </h2>
              </div>
              <span className="rounded-full bg-[#EEF6FF] text-[var(--text-brand)] px-2.5 py-0.5 text-[11.5px] font-bold tabular-nums">
                {liveUpNext.length} waiting
              </span>
            </div>

            <div className="relative flex-1 min-h-[420px]">
              <div className="scroller-fade-y absolute inset-0 space-y-2.5 overflow-y-auto pe-1 pb-6 snap-y snap-mandatory no-scrollbar">
              {liveUpNext.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#CFE2F5] bg-[#F7FBFF] p-5 text-center text-[13px] text-[#5B7493]">
                  No patients waiting in queue right now.
                </div>
              ) : (
                liveUpNext.map((item, idx) => {
                  const isFirst = idx === 0;
                  const isEmergency = item.priority === "emergency";
                  const isHighPriority = item.priority === "priority";
                  return (
                    <div
                      key={item.id}
                      className={`snap-start rounded-2xl px-3.5 py-3 border transition-colors ${
                        isEmergency
                          ? "bg-[#FFF1F2] border-[#FECDD3]"
                          : isHighPriority
                            ? "bg-[#FEF7E2] border-[#F5DFA1]"
                            : isFirst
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
                            isEmergency
                              ? "bg-[#FFE4E6] text-[#BE123C]"
                              : isHighPriority || item.tagLabel === "Senior Priority"
                                ? "bg-[#FDE68A] text-[#92400E]"
                                : "bg-[#EBF4FE] text-[#17559E]"
                          }`}
                        >
                          {item.tagLabel}
                        </span>
                      </div>

                      <div className="mt-1.5 flex items-end justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-[14px] font-bold text-[var(--text-primary)] truncate">
                            {item.patientName}
                          </p>
                          <p className="text-[11.5px] text-[#5B7493]">
                            {item.ageLabel} · {item.genderLabel}
                          </p>
                          <p className="mt-1 flex items-center gap-1.5 text-[12px] font-semibold text-[#2E4D6E] truncate">
                            <Stethoscope className="w-3.5 h-3.5 shrink-0 text-[var(--text-brand)]" />
                            <span className="truncate">{item.reason}</span>
                          </p>
                          {(isEmergency || isHighPriority) && (
                            <p
                              className={`mt-1 truncate text-[11px] font-bold ${
                                isEmergency ? "text-[#BE123C]" : "text-[#92400E]"
                              }`}
                            >
                              Urgent detail:{" "}
                              {item.urgencyNote ||
                                (isEmergency ? "Accident / Emergency" : "Aged / Priority Case")}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={busy || offDutyState || pausedState}
                          onClick={() => handleCallSpecific(item)}
                          className="h-[34px] px-4 rounded-xl bg-[var(--bg-primary)] hover:bg-[#0A63C9] text-[var(--text-on-primary)] font-semibold text-[12.5px] shadow-sm transition-colors shrink-0 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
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
          </motion.section>
        </div>
        )}
      </motion.div>
      </main>

      {/* Reports / Past Patients Today Modal (with Recall) */}
      <AnimatePresence>
      {reportsOpen && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-[#0B1F3A]/45 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-2xl rounded-[24px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_24px_64px_rgba(11,31,58,0.22)] overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#E8F1FA] flex items-center justify-between">
              <div>
                <h3 className="text-[18px] font-extrabold text-[var(--text-primary)]">
                  Attended Patients Today — {activeDoctor.name}
                </h3>
                <p className="text-[12.5px] text-[#5B7493]">
                  {formattedDateRange} · {todayAttendedRows.length} completed consultations · Click Recall to call a past patient back in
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
              {todayAttendedRows.length === 0 ? (
                <p className="text-center text-[13.5px] text-[#5B7493] py-6">
                  No completed consultations recorded yet today.
                </p>
              ) : (
                todayAttendedRows.map((row) => (
                  <div
                    key={`${row.id}-${row.tokenNumber}`}
                    className="rounded-xl border border-[#E2EEF9] bg-[#F9FCFF] p-4 flex flex-col gap-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-[var(--text-primary)] tabular-nums">
                        {row.tokenNumber} · {row.patientName}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[12px] font-semibold text-[#13A47B] tabular-nums">
                          Completed {row.completedAt || "Today"}
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRecallPastPatient(row)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#EEF6FF] hover:bg-[#DCEEFF] border border-[#C4DFFD] px-2.5 py-1 text-[12px] font-bold text-[var(--text-brand)] cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Recall</span>
                        </button>
                      </div>
                    </div>
                    <p className="text-[13px] text-[#3C5878] font-medium">{row.reason}</p>
                    {row.note && (
                      <p className="text-[12.5px] text-[#5B7493] bg-[var(--bg-surface)] border border-[#E8F1FA] rounded-lg px-3 py-2 mt-0.5">
                        Note: {row.note}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* PDF Report Preview Modal */}
      <AnimatePresence>
      {pdfPreviewUrl && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-[#0B1F3A]/45 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-4xl h-[86vh] rounded-[24px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_24px_64px_rgba(11,31,58,0.22)] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-[#E8F1FA] flex items-center justify-between gap-3">
              <div>
                <h3 className="text-[17px] font-extrabold text-[var(--text-primary)]">
                  PDF Report Preview — {activeDoctor.name}
                </h3>
                <p className="text-[12px] text-[#5B7493]">
                  Review the formatted MedcueQ report before downloading.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleExportCsv(
                      reportPeriodMode === "monthly" ? "monthly" : "daily",
                      "pdf"
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-primary)] hover:bg-[#0A63C9] text-white px-4 py-2 text-[12.5px] font-bold cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(pdfPreviewUrl);
                    setPdfPreviewUrl(null);
                  }}
                  className="w-9 h-9 rounded-xl bg-[#F3F8FE] text-[#355273] flex items-center justify-center hover:bg-[#E5F0FC]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              src={pdfPreviewUrl}
              title="PDF Report Preview"
              className="flex-1 w-full bg-[#F1F5F9]"
            />
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Download Patient Report (PDF) Modal */}
      <AnimatePresence>
      {downloadReportModalOpen && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-[#0B1F3A]/40 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-md rounded-[24px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_24px_64px_rgba(11,31,58,0.22)] p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[18px] font-extrabold text-[var(--text-primary)]">
                  Download Patient Report (PDF)
                </h3>
                <p className="text-[12.5px] text-[#5B7493]">
                  Export {activeDoctor.name}&apos;s attended patients in Daily, Monthly, or Custom Range.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDownloadReportModalOpen(false)}
                className="w-8 h-8 rounded-lg bg-[#F3F8FE] text-[#355273] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <span className="block text-[12px] font-bold text-[#17365D]">
                Select Report Period
              </span>
              <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#F4F9FF] border border-[#DCEAF7] p-1">
                {(
                  [
                    { key: "daily", label: "Daily" },
                    { key: "monthly", label: "Monthly" },
                    { key: "custom", label: "Custom Range" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setReportPeriodMode(opt.key);
                      const today = getLocalDateIso();
                      if (opt.key === "daily") {
                        setFromDate(today);
                        setToDate(today);
                      } else if (opt.key === "monthly") {
                        setFromDate(`${today.slice(0, 7)}-01`);
                        setToDate(today);
                      }
                    }}
                    className={`rounded-lg py-2 text-[12.5px] font-bold transition-colors cursor-pointer ${
                      reportPeriodMode === opt.key
                        ? "bg-[var(--bg-primary)] text-[var(--text-on-primary)] shadow-xs"
                        : "text-[#476485] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {reportPeriodMode === "custom" && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <label className="block text-[11.5px] font-semibold text-[#5B7493]">
                    From Date
                    <input
                      type="date"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3 py-2 text-[12.5px] text-[var(--text-primary)]"
                    />
                  </label>
                  <label className="block text-[11.5px] font-semibold text-[#5B7493]">
                    To Date
                    <input
                      type="date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] px-3 py-2 text-[12.5px] text-[var(--text-primary)]"
                    />
                  </label>
                </div>
              )}

              <div className="rounded-xl bg-[#EEF6FF] border border-[#D4E6FA] px-3.5 py-2.5 text-[12.5px] text-[#355273] flex items-center justify-between">
                <span className="font-semibold">Selected Range:</span>
                <span className="font-bold text-[var(--text-primary)] tabular-nums">
                  {reportPeriodMode === "daily"
                    ? `Today (${getLocalDateIso()})`
                    : reportPeriodMode === "monthly"
                      ? `This Month (${getLocalDateIso().slice(0, 7)})`
                      : `${fromDate} → ${toDate}`}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-[#E8F1FA]">
              <button
                type="button"
                onClick={() => setDownloadReportModalOpen(false)}
                className="rounded-xl border border-[#DCEAF7] px-4 py-2 text-[13px] font-semibold text-[#476485] hover:bg-[#F5FAFF] cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  handleExportCsv(
                    reportPeriodMode === "monthly" ? "monthly" : "daily",
                    "pdf"
                  );
                  setDownloadReportModalOpen(false);
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0F8B7E] to-[#12A394] text-white px-5 py-2 text-[13px] font-bold shadow-sm hover:brightness-105 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download PDF</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Profile Picture Preview & Confirm Modal */}
      <AnimatePresence>
      {profilePhotoModalOpen && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-[#0B1F3A]/40 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-sm rounded-[24px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_24px_64px_rgba(11,31,58,0.22)] p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[18px] font-extrabold text-[var(--text-primary)]">
                  Doctor Profile Picture
                </h3>
                <p className="text-[12px] text-[#5B7493]">
                  Preview how your photo fits inside the circle before saving.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingAvatarPreview(null);
                  setProfilePhotoModalOpen(false);
                }}
                className="w-8 h-8 rounded-lg bg-[#F3F8FE] text-[#355273] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col items-center gap-3 py-1">
              {(() => {
                const { drawW, drawH, maxX, maxY } = getAvatarBounds(148, avatarZoom);
                const clampedX = Math.max(-maxX, Math.min(maxX, avatarOffsetX));
                const clampedY = Math.max(-maxY, Math.min(maxY, avatarOffsetY));
                return (
                  <div
                    onPointerDown={(e) => {
                      if (!pendingAvatarPreview) return;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setIsDraggingAvatar(true);
                      avatarDragRef.current = {
                        startX: e.clientX,
                        startY: e.clientY,
                        origX: clampedX,
                        origY: clampedY,
                      };
                    }}
                    onPointerMove={(e) => {
                      if (!isDraggingAvatar || !avatarDragRef.current) return;
                      const dx = e.clientX - avatarDragRef.current.startX;
                      const dy = e.clientY - avatarDragRef.current.startY;
                      setAvatarOffsetX(Math.max(-maxX, Math.min(maxX, avatarDragRef.current.origX + dx)));
                      setAvatarOffsetY(Math.max(-maxY, Math.min(maxY, avatarDragRef.current.origY + dy)));
                    }}
                    onPointerUp={() => {
                      setIsDraggingAvatar(false);
                      avatarDragRef.current = null;
                    }}
                    onPointerCancel={() => {
                      setIsDraggingAvatar(false);
                      avatarDragRef.current = null;
                    }}
                    onWheel={(e) => {
                      if (!pendingAvatarPreview) return;
                      e.preventDefault();
                      const nextZoom = Math.max(
                        1.05,
                        Math.min(2.5, Number((avatarZoom + (e.deltaY < 0 ? 0.1 : -0.1)).toFixed(2)))
                      );
                      const nextBounds = getAvatarBounds(148, nextZoom);
                      setAvatarZoom(nextZoom);
                      setAvatarOffsetX((x) => Math.max(-nextBounds.maxX, Math.min(nextBounds.maxX, x)));
                      setAvatarOffsetY((y) => Math.max(-nextBounds.maxY, Math.min(nextBounds.maxY, y)));
                    }}
                    className={`h-[148px] w-[148px] rounded-full border-4 border-[#DCEAF7] shadow-md overflow-hidden bg-[#EEF6FF] flex items-center justify-center relative touch-none select-none ${
                      pendingAvatarPreview
                        ? isDraggingAvatar
                          ? "cursor-grabbing"
                          : "cursor-grab"
                        : ""
                    }`}
                  >
                    {pendingAvatarPreview ? (
                      <img
                        src={pendingAvatarPreview}
                        alt="Selected profile preview"
                        draggable={false}
                        className="max-w-none select-none pointer-events-none shrink-0"
                        style={{
                          width: `${drawW}px`,
                          height: `${drawH}px`,
                          transform: `translate(${clampedX}px, ${clampedY}px)`,
                        }}
                      />
                    ) : (
                      <StaffAvatar
                        id={activeDoctor.id}
                        name={activeDoctor.name}
                        avatarUrl={activeDoctor.avatarUrl}
                        size={140}
                      />
                    )}
                  </div>
                );
              })()}

              {pendingAvatarPreview && (
                <div className="flex items-center gap-3 text-[11.5px] font-medium text-[#5B7493]">
                  <span>Drag photo with mouse to position · Scroll to zoom</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarZoom(1.2);
                      setAvatarOffsetX(0);
                      setAvatarOffsetY(0);
                    }}
                    className="font-bold text-[var(--text-brand)] hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              )}

              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border border-[#C4DFFD] bg-[#EEF6FF] hover:bg-[#DCEEFF] px-4 py-2 text-[13px] font-bold text-[var(--text-brand)] cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>{pendingAvatarPreview ? "Choose Another Photo" : "Select Photo"}</span>
              </button>
            </div>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-[#E8F1FA]">
              <button
                type="button"
                onClick={() => {
                  setPendingAvatarPreview(null);
                  setProfilePhotoModalOpen(false);
                }}
                className="rounded-xl border border-[#DCEAF7] px-4 py-2 text-[13px] font-semibold text-[#476485] hover:bg-[#F5FAFF] cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!pendingAvatarPreview}
                onClick={handleConfirmAvatarSave}
                className="rounded-xl bg-[var(--bg-primary)] hover:bg-[#0A63C9] text-white px-5 py-2 text-[13px] font-bold disabled:opacity-45 cursor-pointer"
              >
                Confirm &amp; Save
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Recall Confirmation Modal */}
      <AnimatePresence>
        {recallConfirmOpen && liveCurrent && (
          <motion.div
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-[#0B1F3A]/40 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-sm rounded-[24px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_24px_64px_rgba(11,31,58,0.22)] p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-[18px] font-extrabold text-[var(--text-primary)] tracking-tight">
                  Recall {liveCurrent.tokenNumber}?
                </h3>
                <button
                  type="button"
                  onClick={() => setRecallConfirmOpen(false)}
                  className="w-8 h-8 rounded-full bg-[#F3F8FE] hover:bg-[#E5F0FB] text-[#355273] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[13.5px] text-[#5B7493] leading-snug">
                This will chime and re-announce <strong>{liveCurrent.patientName}</strong> ({liveCurrent.tokenNumber}) on the lobby TV display for {activeDoctor.cabin}.
              </p>
              <div className="flex justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setRecallConfirmOpen(false)}
                  className="min-h-[40px] rounded-xl border border-[#DCEAF7] px-4 text-[13px] font-semibold text-[#476485] hover:bg-[#F5FAFF] cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <motion.button
                  type="button"
                  whileTap={prefersReduced ? undefined : { scale: 0.97 }}
                  disabled={busy}
                  onClick={() => {
                    setRecallConfirmOpen(false);
                    handleRecallCurrent();
                  }}
                  className="min-h-[40px] rounded-xl bg-[var(--bg-primary)] hover:bg-[#0A63C9] text-white px-4 text-[13px] font-bold cursor-pointer transition-colors"
                >
                  Recall Now
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sign Out Confirmation Modal */}
      <AnimatePresence>
        {signOutConfirmOpen && (
          <motion.div
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-[#0B1F3A]/40 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-sm rounded-[24px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_24px_64px_rgba(11,31,58,0.22)] p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-[18px] font-extrabold text-[var(--text-primary)] tracking-tight">
                  Confirm Sign Out
                </h3>
                <button
                  type="button"
                  onClick={() => setSignOutConfirmOpen(false)}
                  className="w-8 h-8 rounded-full bg-[#F3F8FE] hover:bg-[#E5F0FB] text-[#355273] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[13.5px] text-[#5B7493]">
                Are you sure you want to sign out of <strong>{activeDoctor.name}</strong>&apos;s Doctor Portal?
              </p>
              <div className="flex justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setSignOutConfirmOpen(false)}
                  className="min-h-[40px] rounded-xl border border-[#DCEAF7] px-4 text-[13px] font-semibold text-[#476485] hover:bg-[#F5FAFF] cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <motion.button
                  type="button"
                  whileTap={prefersReduced ? undefined : { scale: 0.97 }}
                  onClick={() => {
                    setSignOutConfirmOpen(false);
                    handleDoctorLogout();
                  }}
                  className="min-h-[40px] rounded-xl bg-[#BE123C] hover:bg-[#9F1239] text-white px-4 text-[13px] font-bold cursor-pointer transition-colors"
                >
                  Yes, Sign Out
                </motion.button>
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
