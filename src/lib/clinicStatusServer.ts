import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface ServerClinicStatus {
  isOpen: boolean;
  reason: string;
  message: string;
  reopenInfo: string;
  updatedAt: string;
}

const STATUS_FILE = path.join(os.tmpdir(), "medcueq-clinic-status.json");

const DEFAULT_STATUS: ServerClinicStatus = {
  isOpen: true,
  reason: "Public Holiday",
  message:
    "The clinic is closed today for a scheduled holiday. Online token booking is temporarily paused.",
  reopenInfo: "Reopens tomorrow at 09:00 AM",
  updatedAt: "",
};

export function getServerClinicStatus(): ServerClinicStatus {
  try {
    if (fs.existsSync(STATUS_FILE)) {
      const raw = fs.readFileSync(STATUS_FILE, "utf8");
      const parsed = JSON.parse(raw) as Partial<ServerClinicStatus>;
      return {
        ...DEFAULT_STATUS,
        ...parsed,
        isOpen: typeof parsed.isOpen === "boolean" ? parsed.isOpen : true,
      };
    }
  } catch {
    // fallback to default
  }
  return { ...DEFAULT_STATUS };
}

export function setServerClinicStatus(
  next: Partial<ServerClinicStatus>
): ServerClinicStatus {
  const current = getServerClinicStatus();
  const updated: ServerClinicStatus = {
    ...current,
    ...next,
    updatedAt: new Date().toISOString(),
  };
  try {
    fs.writeFileSync(STATUS_FILE, JSON.stringify(updated, null, 2), "utf8");
  } catch {
    // ignore write error
  }
  return updated;
}
