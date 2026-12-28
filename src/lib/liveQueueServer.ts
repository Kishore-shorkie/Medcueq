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

const DEFAULT_QUEUE: DemoLiveQueueState = {
  nowServing: {
    tokenNumber: "—",
    patientName: "Waiting",
    doctorName: "",
    cabin: "",
  },
  upNext: [],
  updatedAt: "",
};

const globalQueue = globalThis as typeof globalThis & {
  __medcueqLiveQueue?: DemoLiveQueueState;
};

export function getDemoLiveQueue(): DemoLiveQueueState {
  return globalQueue.__medcueqLiveQueue ?? DEFAULT_QUEUE;
}

export function setDemoLiveQueue(
  next: Omit<DemoLiveQueueState, "updatedAt">
): DemoLiveQueueState {
  const updated: DemoLiveQueueState = {
    ...next,
    updatedAt: new Date().toISOString(),
  };
  globalQueue.__medcueqLiveQueue = updated;
  return updated;
}
