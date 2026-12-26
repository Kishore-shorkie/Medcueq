import { EventEmitter } from "node:events";

export interface QueueEvent {
  type: "queue_updated" | "token_called" | "doctor_updated" | "reset";
  tokenNumber?: string;
  cabin?: string | null;
  doctorName?: string | null;
  departmentName?: string | null;
  priority?: string;
  timestamp: string;
}

const globalForEvents = globalThis as typeof globalThis & {
  __medicueqEmitter?: EventEmitter;
};

export function getQueueEmitter(): EventEmitter {
  if (!globalForEvents.__medicueqEmitter) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(200);
    globalForEvents.__medicueqEmitter = emitter;
  }
  return globalForEvents.__medicueqEmitter;
}

export function emitQueueEvent(event: Omit<QueueEvent, "timestamp">) {
  const payload: QueueEvent = {
    ...event,
    timestamp: new Date().toISOString(),
  };
  getQueueEmitter().emit("update", payload);
}
