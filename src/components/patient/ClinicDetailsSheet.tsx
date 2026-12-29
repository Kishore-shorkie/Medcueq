"use client";

import { useEffect } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Clock, MapPin, Phone, X } from "lucide-react";
import type { ClinicBookingStatus } from "@/lib/portalAuth";

export function ClinicDetailsSheet({
  open,
  onClose,
  onGetToken,
  clinicStatus,
}: {
  open: boolean;
  onClose: () => void;
  onGetToken: () => void;
  clinicStatus?: ClinicBookingStatus;
}) {
  const prefersReduced = useReducedMotion();
  const tapSpring = prefersReduced ? undefined : { scale: 0.97 };

  const clinicName = clinicStatus?.clinicName || "Apollo City OPD";
  const clinicLocation = clinicStatus?.clinicLocation || "Chennai";
  const supportPhone = clinicStatus?.supportPhone || "";
  const isOpen = clinicStatus?.isOpen ?? true;
  const statusDetail = isOpen
    ? "Mon – Sat · 8:00 AM to 8:00 PM (Open Now)"
    : `${clinicStatus?.reason || "Closed Today"}${
        clinicStatus?.reopenInfo ? ` · ${clinicStatus.reopenInfo}` : ""
      }`;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReduced ? 0 : 0.18 }}
            onClick={onClose}
            className="absolute inset-0 bg-[var(--overlay-scrim)] backdrop-blur-[2px]"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Clinic details"
            initial={prefersReduced ? { opacity: 0 } : { y: "100%" }}
            animate={prefersReduced ? { opacity: 1 } : { y: 0 }}
            exit={
              prefersReduced
                ? { opacity: 0 }
                : { y: "100%", transition: { duration: 0.18, ease: "easeIn" } }
            }
            transition={{ type: "spring", bounce: 0, duration: 0.28 }}
            drag={prefersReduced ? false : "y"}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.05, bottom: 0.45 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 450) {
                onClose();
              }
            }}
            className="relative z-10 w-full max-w-[390px] rounded-t-[24px] sm:rounded-[24px] bg-[var(--bg-surface)] px-5 pt-3 -mb-12 pb-[calc(1.75rem+3rem)] sm:mb-0 sm:pb-6 shadow-[0_-8px_30px_rgba(23,54,93,0.12)]"
          >
            <div
              aria-hidden="true"
              className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-subtle)] sm:hidden"
            />

            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-[18px] font-bold text-[var(--text-primary)]">
                  {clinicName}
                </h3>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  Outpatient Department · MedcueQ
                </p>
              </div>
              <button
                type="button"
                aria-label="Close clinic details"
                onClick={onClose}
                className="inline-flex min-h-[44px] min-w-[44px] -me-2 -mt-2 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-muted)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 space-y-3 text-[13px] text-[var(--text-secondary)]">
              <div className="flex items-start gap-2.5">
                <MapPin
                  aria-hidden="true"
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-brand)]"
                />
                <span>{clinicLocation}</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock
                  aria-hidden="true"
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    isOpen ? "text-[var(--text-brand)]" : "text-[var(--status-error)]"
                  }`}
                />
                <span className={!isOpen ? "font-semibold text-[var(--status-error)]" : ""}>
                  {statusDetail}
                </span>
              </div>
              {supportPhone && (
                <div className="flex items-start gap-2.5">
                  <Phone
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-brand)]"
                  />
                  <span>Reception Desk: {supportPhone}</span>
                </div>
              )}
            </div>

            <motion.button
              type="button"
              whileTap={tapSpring}
              disabled={!isOpen}
              onClick={onGetToken}
              className="medicueq-cta-primary mt-5 flex min-h-[48px] w-full items-center justify-center text-[15px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isOpen ? "Get Your Token" : "Booking Closed"}
            </motion.button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
