"use client";

import { motion, useReducedMotion } from "motion/react";

export type LiveQueueStage = "waiting" | "next" | "turn" | "completed";

export function JourneyStepper({ stage }: { stage: LiveQueueStage }) {
  const prefersReduced = useReducedMotion();
  const isCompleted = stage === "completed";
  const scaleX =
    stage === "turn" || isCompleted
      ? 1
      : stage === "next"
      ? 0.56
      : 0.22;

  const activeIdx =
    stage === "turn" || isCompleted ? 2 : stage === "next" ? 1 : 0;

  return (
    <div className="medicueq-card flex flex-col gap-[10px] px-[16px] py-[14px]">
      <div className="relative flex items-center">
        {/* Track */}
        <div className="h-[4px] w-full overflow-hidden rounded-full bg-[#d8e5ee]">
          <motion.div
            className={`h-full w-full origin-left rounded-full ${
              isCompleted ? "bg-[var(--status-success)]" : "bg-[#1d64d2]"
            }`}
            initial={false}
            animate={{ scaleX }}
            transition={
              prefersReduced
                ? { duration: 0 }
                : { type: "spring", bounce: 0, duration: 0.34 }
            }
          />
        </div>

        {/* 3 Milestone Dots */}
        <div className="pointer-events-none absolute inset-x-0 flex items-center justify-between px-[6px]">
          {[0, 1, 2].map((idx) => {
            const reached = idx <= activeIdx;
            return (
              <span
                key={idx}
                className={`h-[11px] w-[11px] rounded-full transition-colors ${
                  reached
                    ? isCompleted
                      ? "bg-[var(--status-success)] ring-2 ring-white"
                      : "bg-[#1d64d2] ring-2 ring-white"
                    : "bg-[#d0dde8] ring-2 ring-white"
                }`}
              />
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between text-[12px]">
        <span
          className={
            stage === "waiting"
              ? "font-bold text-[#1d64d2]"
              : "font-semibold text-[var(--text-primary)]"
          }
        >
          Waiting
        </span>
        <span
          className={
            stage === "next"
              ? "font-bold text-[#1d64d2]"
              : stage === "turn" || isCompleted
              ? "font-semibold text-[#1d64d2]"
              : "font-medium text-[var(--text-muted)]"
          }
        >
          Next
        </span>
        <span
          className={
            stage === "turn"
              ? "font-bold text-[#1d64d2]"
              : isCompleted
              ? "font-bold text-[var(--status-success)]"
              : "font-medium text-[var(--text-muted)]"
          }
        >
          {isCompleted ? "Completed" : "Your Turn"}
        </span>
      </div>
    </div>
  );
}
