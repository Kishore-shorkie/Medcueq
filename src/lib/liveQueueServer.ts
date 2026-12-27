import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface DemoDisplayQueueRow {
  tokenNumber: string;
  patientName: string;
  cabin: string;
  doctorName: string;
  status: "next" | "waiting" | "paused";
}

export interface DemoLiveQueueState {
  nowServing: {
    tokenNumber: string;
    patientName: string;
    doctorName: string;
    cabin: string;
  };
  upNext: DemoDisplayQueueRow[];
  updatedAt: string;
}

const QUEUE_FILE = path.join(os.tmpdir(), "medcueq-live-queue.json");

const DEFAULT_QUEUE: DemoLiveQueueState = {
  nowServing: {
    tokenNumber: "D-018",
    patientName: "Karthik R.",
    doctorName: "Dr. Kumar",
    cabin: "Cabin 2",
  },
  upNext: [
    {
      tokenNumber: "D-019",
      patientName: "Meena S.",
      cabin: "Cabin 2",
      doctorName: "Dr. Kumar",
      status: "next",
    },
    {
      tokenNumber: "D-020",
      patientName: "Vijay Anand",
      cabin: "Cabin 2",
      doctorName: "Dr. Kumar",
      status: "waiting",
    },
    {
      tokenNumber: "D-021",
      patientName: "Lakshmi R.",
      cabin: "Cabin 2",
      doctorName: "Dr. Kumar",
      status: "waiting",
    },
  ],
  updatedAt: "",
};

export function getDemoLiveQueue(): DemoLiveQueueState {
  try {
    if (fs.existsSync(QUEUE_FILE)) {
      const raw = fs.readFileSync(QUEUE_FILE, "utf8");
      const parsed = JSON.parse(raw) as Partial<DemoLiveQueueState>;
      if (parsed.nowServing && Array.isArray(parsed.upNext)) {
        return {
          nowServing: parsed.nowServing,
          upNext: parsed.upNext,
          updatedAt: parsed.updatedAt || "",
        };
      }
    }
  } catch {
    // fallback
  }
  return DEFAULT_QUEUE;
}

export function setDemoLiveQueue(
  next: Omit<DemoLiveQueueState, "updatedAt">
): DemoLiveQueueState {
  const updated: DemoLiveQueueState = {
    ...next,
    updatedAt: new Date().toISOString(),
  };
  try {
    fs.writeFileSync(QUEUE_FILE, JSON.stringify(updated, null, 2), "utf8");
  } catch {
    // ignore
  }
  return updated;
}
