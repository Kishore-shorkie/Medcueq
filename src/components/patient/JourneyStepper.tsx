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
    <div
      className="medicueq-card flex flex-col gap-[10px] px-[16px] py-[14px]"
      role="progressbar"
      aria-label="Queue progress"
      aria-valuemin={1}
      aria-valuemax={3}
      aria-valuenow={activeIdx + 1}
      aria-valuetext={
        isCompleted
          ? "Completed"
          : stage === "turn"
          ? "Your turn"
          : stage === "next"
          ? "You are next"
          : "Waiting"
      }
    >
      <div className="relative flex items-center">
        {/* Track */}
        <div className="h-[4px] w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
          <motion.div
            className={`h-full w-full origin-left rounded-full ${
              isCompleted ? "bg-[var(--status-success)]" : "bg-[var(--bg-primary)]"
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
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 flex items-center justify-between px-[6px]"
        >
          {[0, 1, 2].map((idx) => {
            const reached = idx <= activeIdx;
            return (
              <span
                key={idx}
                className={`h-[11px] w-[11px] rounded-full transition-colors ${
                  reached
                    ? isCompleted
                      ? "bg-[var(--status-success)] ring-2 ring-[var(--bg-surface)]"
                      : "bg-[var(--bg-primary)] ring-2 ring-[var(--bg-surface)]"
                    : "bg-[var(--border-subtle)] ring-2 ring-[var(--bg-surface)]"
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
              ? "font-bold text-[var(--text-brand)]"
              : "font-semibold text-[var(--text-primary)]"
          }
        >
          Waiting
        </span>
        <span
          className={
            stage === "next"
              ? "font-bold text-[var(--text-brand)]"
              : stage === "turn" || isCompleted
              ? "font-semibold text-[var(--text-brand)]"
              : "font-medium text-[var(--text-muted)]"
          }
        >
          Next
        </span>
        <span
          className={
            stage === "turn"
              ? "font-bold text-[var(--text-brand)]"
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
