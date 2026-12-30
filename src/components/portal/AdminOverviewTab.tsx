"use client";

import { useMemo } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Clock,
  ExternalLink,
  FileText,
  MonitorPlay,
  Plus,
  SlidersHorizontal,
  Stethoscope,
  Users,
} from "lucide-react";
import { StaffAvatar } from "@/components/portal/StaffAvatar";
import type { ClinicBookingStatus } from "@/lib/portalAuth";
import type { QueueSnapshot } from "@/lib/types";

interface AdminOverviewTabProps {
  snapshot: QueueSnapshot | null;
  bookingStatus: ClinicBookingStatus;
  onAddDoctor: () => void;
  onOpenReports: (doctorName?: string) => void;
  onOpenSettings: () => void;
  onOpenDoctors: () => void;
}

const EASE_APPLE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function OverviewSkeleton() {
  return (
    <div className="flex-1 flex flex-col gap-4 animate-pulse" aria-hidden="true">
      {/* 4 KPI Skeletons */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-24 rounded-full bg-[#E6F0FA]" />
              <div className="h-9 w-9 rounded-xl bg-[#E6F0FA]" />
            </div>
            <div className="h-8 w-16 rounded-lg bg-[#E0ECF8]" />
            <div className="h-3 w-32 rounded-full bg-[#EEF5FC]" />
          </div>
        ))}
      </div>

      {/* Quick Actions Skeleton */}
      <div className="h-[58px] rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] px-4 flex items-center justify-between">
        <div className="h-3.5 w-24 rounded-full bg-[#E6F0FA]" />
        <div className="flex gap-2">
          <div className="h-9 w-28 rounded-xl bg-[#E6F0FA]" />
          <div className="h-9 w-24 rounded-xl bg-[#EEF5FC]" />
          <div className="h-9 w-28 rounded-xl bg-[#EEF5FC]" />
        </div>
      </div>

      {/* Charts Row Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 h-[290px] rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] p-5 flex flex-col gap-4">
          <div className="h-5 w-44 rounded-lg bg-[#E6F0FA]" />
          <div className="flex-1 rounded-2xl bg-[#EEF5FC]" />
        </div>
        <div className="lg:col-span-5 h-[290px] rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] p-5 flex flex-col gap-4">
          <div className="h-5 w-40 rounded-lg bg-[#E6F0FA]" />
          <div className="flex-1 flex items-center justify-center">
            <div className="h-36 w-36 rounded-full border-[18px] border-[#E6F0FA]" />
          </div>
        </div>
      </div>

      {/* Live Load by Doctor Full-Width Skeleton */}
      <div className="rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] p-5 space-y-3.5">
        <div className="h-5 w-44 rounded-lg bg-[#E6F0FA]" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-2 rounded-2xl border border-[#E8F1FA] p-3">
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-full bg-[#E6F0FA]" />
                <div className="h-3.5 w-36 rounded-full bg-[#E6F0FA]" />
              </div>
              <div className="h-2 w-full rounded-full bg-[#EEF5FC]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string;
}

function FrostedTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0];
  return (
    <div className="rounded-xl border border-[#DCEAF7] bg-white/95 backdrop-blur-md px-3 py-2 shadow-[0_10px_24px_rgba(13,35,64,0.12)]">
      {label && (
        <p className="text-[11px] font-bold text-[#5B7493] mb-0.5">{label}</p>
      )}
      <p className="text-[13px] font-extrabold text-[var(--text-primary)] tabular-nums">
        {item.value ?? 0}{" "}
        <span className="text-[11px] font-semibold text-[#5B7493]">
          {item.value === 1 ? "token" : "tokens"}
        </span>
      </p>
    </div>
  );
}

export function AdminOverviewTab({
  snapshot,
  bookingStatus,
  onAddDoctor,
  onOpenReports,
  onOpenSettings,
  onOpenDoctors,
}: AdminOverviewTabProps) {
  const prefersReduced = useReducedMotion();

  const analytics = useMemo(() => {
    if (!snapshot) return null;

    const doctorsSorted = [...snapshot.doctors].sort(
      (a, b) => (b.waitingCount ?? 0) - (a.waitingCount ?? 0)
    );
    const maxWaiting = Math.max(
      1,
      ...doctorsSorted.map((d) => d.waitingCount ?? 0)
    );
    const overloadedDoctors = doctorsSorted.filter((d) => (d.waitingCount ?? 0) >= 8);
    const pendingPriorityCount = snapshot.tokens.filter(
      (t) => t.priorityStatus === "pending"
    ).length;
    const skippedCount = snapshot.tokens.filter((t) => t.status === "skipped").length;

    // Group arrivals by clinic local hour (IST)
    const hourBuckets = new Map<number, number>();
    for (let h = 9; h <= 19; h += 1) {
      hourBuckets.set(h, 0);
    }
    for (const token of snapshot.tokens) {
      const dt = new Date(token.createdAt);
      if (Number.isNaN(dt.getTime())) continue;
      const hourStr = new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Kolkata",
        hour: "numeric",
        hour12: false,
      }).format(dt);
      const hr = Number(hourStr);
      if (Number.isFinite(hr)) {
        const clamped = Math.min(20, Math.max(8, hr));
        hourBuckets.set(clamped, (hourBuckets.get(clamped) ?? 0) + 1);
      }
    }

    const hourly = Array.from(hourBuckets.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([hour, count]) => {
        const suffix = hour < 12 ? "AM" : "PM";
        const display12 = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
        return {
          hour,
          label: `${display12} ${suffix}`,
          shortLabel: `${display12}${suffix === "AM" ? "A" : "P"}`,
          count,
        };
      });
    const peakHour = hourly.reduce(
      (best, cur) => (cur.count > best.count ? cur : best),
      hourly[0] ?? { hour: 0, label: "—", shortLabel: "—", count: 0 }
    );

    // Queue Status Breakdown for Donut Chart
    const { stats } = snapshot;
    const inConsult = stats.serving + stats.calling;
    const statusBreakdown = [
      { name: "Completed", value: stats.completed, color: "#13A47B" },
      { name: "Waiting", value: stats.waiting, color: "#0E74E8" },
      { name: "Consulting", value: inConsult, color: "#1EC6B6" },
      { name: "On Hold", value: stats.hold, color: "#D97706" },
      { name: "Skipped", value: skippedCount, color: "#BE123C" },
    ].filter((s) => s.value > 0);
    const completionPct =
      stats.totalToday > 0
        ? Math.round((stats.completed / stats.totalToday) * 100)
        : 0;

    return {
      doctorsSorted,
      maxWaiting,
      overloadedDoctors,
      pendingPriorityCount,
      skippedCount,
      hourly,
      peakHour,
      statusBreakdown,
      completionPct,
    };
  }, [snapshot]);

  if (!snapshot || !analytics) {
    return <OverviewSkeleton />;
  }

  const { stats } = snapshot;
  const hasAlerts =
    !bookingStatus.isOpen ||
    analytics.overloadedDoctors.length > 0 ||
    analytics.pendingPriorityCount > 0;

  return (
    <section className="flex-1 flex flex-col gap-4">
      {/* Live Alert Banner (only shown when action is needed) */}
      {hasAlerts && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: EASE_APPLE }}
          className={`rounded-[18px] border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
            !bookingStatus.isOpen
              ? "bg-[#FFF1F2] border-[#FECDD3] text-[#9F1239]"
              : "bg-[#FEF7E2] border-[#F5DFA1] text-[#92400E]"
          }`}
        >
          <div className="flex items-center gap-2.5 text-[13px] font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {!bookingStatus.isOpen
                ? `Online token booking is currently closed (${bookingStatus.reason}).`
                : analytics.pendingPriorityCount > 0
                  ? `${analytics.pendingPriorityCount} priority request${analytics.pendingPriorityCount === 1 ? "" : "s"} awaiting reception review.`
                  : `${analytics.overloadedDoctors[0].name} has ${analytics.overloadedDoctors[0].waitingCount ?? 0} patients waiting in queue.`}
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              !bookingStatus.isOpen ? onOpenSettings() : onOpenDoctors()
            }
            className="inline-flex items-center gap-1 text-[12px] font-extrabold hover:underline cursor-pointer whitespace-nowrap"
          >
            <span>{!bookingStatus.isOpen ? "Manage Booking" : "View Doctors"}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </motion.div>
      )}

      {/* Row 1: 4 Theme-Matched Live KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: EASE_APPLE }}
          className="rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_8px_22px_rgba(23,54,93,0.05)] p-5 flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-bold text-[#5B7493]">Total Today</span>
            <span className="w-9 h-9 rounded-xl bg-[#EAF4FF] text-[var(--text-brand)] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <p className="text-[30px] leading-none font-extrabold text-[var(--text-primary)] tabular-nums">
            {stats.totalToday}
          </p>
          <p className="text-[12px] font-medium text-[#5B7493] tabular-nums">
            <span className="font-bold text-[#0D6B53]">{stats.completed}</span> completed ·{" "}
            {analytics.skippedCount} skipped
          </p>
        </motion.div>

        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.04, ease: EASE_APPLE }}
          className="rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_8px_22px_rgba(23,54,93,0.05)] p-5 flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-bold text-[#5B7493]">Waiting Now</span>
            <span className="w-9 h-9 rounded-xl bg-[#E7F8F3] text-[#0D6B53] flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4" />
            </span>
          </div>
          <p className="text-[30px] leading-none font-extrabold text-[var(--text-primary)] tabular-nums">
            {stats.waiting}
          </p>
          <p className="text-[12px] font-medium text-[#5B7493] tabular-nums">
            {stats.emergencyActive > 0 ? (
              <span className="font-bold text-[#BE123C]">
                {stats.emergencyActive} emergency active
              </span>
            ) : (
              `${stats.serving + stats.calling} in consultation`
            )}
          </p>
        </motion.div>

        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.08, ease: EASE_APPLE }}
          className="rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_8px_22px_rgba(23,54,93,0.05)] p-5 flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-bold text-[#5B7493]">Avg Wait Time</span>
            <span
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                stats.avgWaitMin > 20
                  ? "bg-[#FEF3C7] text-[#B45309]"
                  : "bg-[#EAF4FF] text-[var(--text-brand)]"
              }`}
            >
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <p className="text-[30px] leading-none font-extrabold text-[var(--text-primary)] tabular-nums">
            {stats.avgWaitMin}
            <span className="text-[15px] font-bold text-[#5B7493] ml-1">min</span>
          </p>
          <p className="text-[12px] font-medium text-[#5B7493] tabular-nums">
            Avg consult {stats.avgServiceMin} min
          </p>
        </motion.div>

        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.12, ease: EASE_APPLE }}
          className="rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_8px_22px_rgba(23,54,93,0.05)] p-5 flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-bold text-[#5B7493]">Active Doctors</span>
            <span className="w-9 h-9 rounded-xl bg-[#E7F8F3] text-[#13A47B] flex items-center justify-center shrink-0">
              <Stethoscope className="w-4 h-4" />
            </span>
          </div>
          <p className="text-[30px] leading-none font-extrabold text-[var(--text-primary)] tabular-nums">
            {stats.activeDoctors}
            <span className="text-[16px] font-bold text-[#7A93AF] ml-1">
              / {stats.totalDoctors}
            </span>
          </p>
          <p className="text-[12px] font-semibold">
            {bookingStatus.isOpen ? (
              <span className="text-[#0D6B53]">Online booking open</span>
            ) : (
              <span className="text-[#BE123C]">Online booking closed</span>
            )}
          </p>
        </motion.div>
      </div>

      {/* Row 2: Quick Actions (above the fold, zero scroll) */}
      <div className="rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_8px_22px_rgba(23,54,93,0.04)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <span className="text-[12.5px] font-extrabold text-[#5B7493] px-1">
          Quick Actions
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onAddDoctor}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-primary)] hover:bg-[#0A63C9] text-white px-3.5 py-2 text-[12.5px] font-bold transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Doctor</span>
          </button>
          <Link
            href="/display"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] hover:bg-[#EAF4FF] text-[var(--text-primary)] px-3.5 py-2 text-[12.5px] font-bold transition-colors"
          >
            <MonitorPlay className="w-3.5 h-3.5 text-[var(--text-brand)]" />
            <span>TV Display</span>
            <ExternalLink className="w-3 h-3 text-[#6D85A0]" />
          </Link>
          <button
            type="button"
            onClick={() => onOpenReports()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] hover:bg-[#EAF4FF] text-[var(--text-primary)] px-3.5 py-2 text-[12.5px] font-bold transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-[#13A47B]" />
            <span>Export Reports</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEAF7] bg-[#F8FBFE] hover:bg-[#EAF4FF] text-[var(--text-primary)] px-3.5 py-2 text-[12.5px] font-bold transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#5B7493]" />
            <span>Booking Settings</span>
          </button>
        </div>
      </div>

      {/* Row 3: Interactive Recharts Analytics (Peak-Hour Area + Queue Status Donut) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Peak-Hour Arrivals Area Chart */}
        <div className="lg:col-span-7 rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_10px_26px_rgba(23,54,93,0.05)] p-5 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-extrabold text-[var(--text-primary)]">
                Peak-Hour Arrivals
              </h2>
              <p className="text-[12px] text-[#5B7493]">
                Hourly token inflow today (IST) — hover to inspect exact counts.
              </p>
            </div>
            {analytics.peakHour.count > 0 && (
              <span className="shrink-0 rounded-full bg-[#EAF4FF] border border-[#CFE4FB] px-3 py-1 text-[11.5px] font-bold text-[var(--text-brand)] tabular-nums whitespace-nowrap">
                Peak: {analytics.peakHour.label} · {analytics.peakHour.count}{" "}
                {analytics.peakHour.count === 1 ? "token" : "tokens"}
              </span>
            )}
          </div>

          <div className="h-[210px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={analytics.hourly}
                margin={{ top: 10, right: 10, left: -24, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="medcueqArrivalsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0E74E8" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#1EC6B6" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8F1FA" vertical={false} />
                <XAxis
                  dataKey="label"
                  interval="preserveStartEnd"
                  minTickGap={14}
                  tick={{ fill: "#6D85A0", fontSize: 10.5, fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#6D85A0", fontSize: 11, fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<FrostedTooltip />} />
                <Area
                  type="monotone"
                  dataKey="count"
                  stroke="#0E74E8"
                  strokeWidth={2.5}
                  fill="url(#medcueqArrivalsFill)"
                  activeDot={{ r: 5, fill: "#0E74E8", stroke: "#ffffff", strokeWidth: 2 }}
                  isAnimationActive={!prefersReduced}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Queue Status Breakdown Donut */}
        <div className="lg:col-span-5 rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_10px_26px_rgba(23,54,93,0.05)] p-5 flex flex-col gap-3">
          <div>
            <h2 className="text-[16px] font-extrabold text-[var(--text-primary)]">
              Queue Status Mix
            </h2>
            <p className="text-[12px] text-[#5B7493]">
              Today&apos;s completion &amp; active queue distribution.
            </p>
          </div>

          {analytics.statusBreakdown.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-[13px] text-[#5B7493]">
              No tokens issued yet today.
            </div>
          ) : (
            <div className="flex-1 flex flex-col sm:flex-row items-center gap-4">
              <div className="relative h-[180px] w-[180px] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics.statusBreakdown}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={54}
                      outerRadius={78}
                      paddingAngle={3}
                      cornerRadius={6}
                      stroke="none"
                      isAnimationActive={!prefersReduced}
                    >
                      {analytics.statusBreakdown.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<FrostedTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[22px] font-extrabold leading-none text-[var(--text-primary)] tabular-nums">
                    {analytics.completionPct}%
                  </span>
                  <span className="text-[10.5px] font-bold text-[#5B7493] mt-0.5">
                    Completed
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-2">
                {analytics.statusBreakdown.map((entry) => (
                  <div
                    key={entry.name}
                    className="flex items-center justify-between gap-2 text-[12.5px]"
                  >
                    <span className="inline-flex items-center gap-2 font-semibold text-[#355273]">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: entry.color }}
                      />
                      {entry.name}
                    </span>
                    <span className="font-extrabold text-[var(--text-primary)] tabular-nums">
                      {entry.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Row 4: Live Load by Doctor (full width, clean 2-column grid on desktop) */}
      <div className="rounded-[20px] bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-[0_10px_26px_rgba(23,54,93,0.05)] p-5 flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-extrabold text-[var(--text-primary)]">
              Live Load by Doctor
            </h2>
            <p className="text-[12px] text-[#5B7493]">
              Click any doctor to open their filtered report.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenDoctors}
            className="text-[12px] font-bold text-[var(--text-brand)] hover:underline cursor-pointer whitespace-nowrap"
          >
            Manage all
          </button>
        </div>

        {analytics.doctorsSorted.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-[#5B7493]">
            No doctors added yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {analytics.doctorsSorted.map((doc) => {
              const waiting = doc.waitingCount ?? 0;
              const pct = Math.min(100, Math.round((waiting / analytics.maxWaiting) * 100));
              const isOverloaded = waiting >= 8;
              const barColor =
                doc.status === "offline"
                  ? "bg-slate-300"
                  : isOverloaded
                    ? "bg-gradient-to-r from-[#D97706] to-[#E11D48]"
                    : doc.status === "break"
                      ? "bg-[#D97706]"
                      : "bg-gradient-to-r from-[#0E74E8] to-[#13A47B]";
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onOpenReports(doc.name)}
                  className="w-full rounded-2xl border border-[#E8F1FA] bg-[#F8FBFE] hover:bg-[#F0F7FF] hover:border-[#CFE4FB] px-3.5 py-2.5 text-start transition-colors cursor-pointer space-y-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <StaffAvatar
                        id={doc.id}
                        name={doc.name}
                        avatarUrl={doc.avatarUrl}
                        size={32}
                        status={doc.status}
                      />
                      <div className="min-w-0">
                        <p className="text-[13px] font-bold text-[var(--text-primary)] truncate">
                          {doc.name}
                        </p>
                        <p className="text-[11px] font-medium text-[#5B7493] truncate">
                          {doc.cabin} · {doc.completedToday ?? 0} done today
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11.5px] font-bold tabular-nums ${
                        isOverloaded
                          ? "bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]"
                          : waiting === 0
                            ? "bg-[#EEF4FA] text-[#5B7493]"
                            : "bg-[#EAF4FF] text-[var(--text-brand)]"
                      }`}
                    >
                      {waiting} waiting
                    </span>
                  </div>

                  <div className="h-2 w-full rounded-full bg-[#E6F0FA] overflow-hidden">
                    <motion.div
                      initial={prefersReduced ? false : { width: 0 }}
                      animate={{ width: `${Math.max(waiting > 0 ? 6 : 0, pct)}%` }}
                      transition={{ duration: 0.45, ease: EASE_APPLE }}
                      className={`h-full rounded-full ${barColor}`}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
