import { prisma } from "./prisma";
import { emitQueueEvent } from "./events";
import { pickNextAlphabetPrefix, pickUniqueDoctorPrefix } from "./utils";
import { getInternetDayKey, getInternetNow } from "./internetTime";
import { seedHospitalData } from "../../prisma/seed";
import type {
  Department,
  Doctor,
  DoctorStatus,
  PriorityRequestStatus,
  QueueSnapshot,
  Token,
  TokenPriority,
  TokenStatus,
} from "./types";

export { getInternetDayKey as getDayKey };

function priorityRank(priority: string): number {
  if (priority === "emergency") return 0;
  if (priority === "priority") return 1;
  return 2;
}

type PrismaTokenWithRelations = {
  id: number;
  tokenNumber: string;
  sequence: number;
  departmentId: string;
  doctorId: string | null;
  patientName: string;
  patientPhone: string | null;
  patientType: string;
  patientAge: number | null;
  patientGender: string | null;
  opNumber: string | null;
  reason: string | null;
  note: string | null;
  priority: TokenPriority;
  requestedPriority: TokenPriority | null;
  urgencyNote: string | null;
  priorityStatus: string;
  status: TokenStatus;
  recallCount: number;
  steppingOutUntil: Date | null;
  nearCabinAt: Date | null;
  createdAt: Date;
  calledAt: Date | null;
  servingAt: Date | null;
  completedAt: Date | null;
  dayKey: string;
  department: {
    code: string;
    name: string;
    color: string;
    floor: string;
    avgServiceMin: number;
  };
  doctor: {
    name: string;
    cabin: string;
  } | null;
};

function mapToken(r: PrismaTokenWithRelations): Token {
  return {
    id: r.id,
    tokenNumber: r.tokenNumber,
    sequence: r.sequence,
    departmentId: r.departmentId,
    departmentCode: r.department.code,
    departmentName: r.department.name,
    departmentColor: r.department.color,
    floor: r.department.floor,
    doctorId: r.doctorId,
    doctorName: r.doctor?.name ?? null,
    cabin: r.doctor?.cabin ?? null,
    patientName: r.patientName,
    patientPhone: r.patientPhone,
    patientType: r.patientType === "existing" ? "existing" : "new",
    patientAge: r.patientAge,
    patientGender: r.patientGender,
    opNumber: r.opNumber,
    reason: r.reason,
    note: r.note,
    priority: r.priority,
    requestedPriority: r.requestedPriority ?? null,
    urgencyNote: r.urgencyNote ?? null,
    priorityStatus:
      r.priorityStatus === "pending" ||
      r.priorityStatus === "approved" ||
      r.priorityStatus === "declined"
        ? r.priorityStatus
        : "none",
    status: r.status,
    recallCount: r.recallCount,
    steppingOutUntil: r.steppingOutUntil ? r.steppingOutUntil.toISOString() : null,
    nearCabinAt: r.nearCabinAt ? r.nearCabinAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
    calledAt: r.calledAt ? r.calledAt.toISOString() : null,
    servingAt: r.servingAt ? r.servingAt.toISOString() : null,
    completedAt: r.completedAt ? r.completedAt.toISOString() : null,
    dayKey: r.dayKey,
  };
}

export async function getSnapshot(): Promise<QueueSnapshot> {
  const internetNow = await getInternetNow();
  const dayKey = getInternetDayKey(internetNow);

  const [deptRows, docRows, tokenRows] = await Promise.all([
    prisma.department.findMany({ orderBy: { name: "asc" } }),
    prisma.doctor.findMany({
      include: { department: { select: { code: true, name: true } } },
      orderBy: { cabin: "asc" },
    }),
    prisma.token.findMany({
      where: { dayKey },
      include: {
        department: {
          select: {
            code: true,
            name: true,
            color: true,
            floor: true,
            avgServiceMin: true,
          },
        },
        doctor: { select: { name: true, cabin: true } },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
  ]);

  const tokens = tokenRows.map((r) => mapToken(r as PrismaTokenWithRelations));

  const waitingTokens = tokens
    .filter((t) => t.status === "waiting")
    .sort((a, b) => {
      const pr = priorityRank(a.priority) - priorityRank(b.priority);
      if (pr !== 0) return pr;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

  const deptWaitingCounts = new Map<string, number>();
  const deptActiveDocs = new Map<string, number>();
  for (const doc of docRows) {
    if (doc.status === "active") {
      deptActiveDocs.set(doc.departmentId, (deptActiveDocs.get(doc.departmentId) ?? 0) + 1);
    }
  }
  const deptAvgMin = new Map<string, number>();
  for (const dept of deptRows) {
    deptAvgMin.set(dept.id, dept.avgServiceMin);
  }

  for (const t of waitingTokens) {
    const ahead = deptWaitingCounts.get(t.departmentId) ?? 0;
    const activeDocCount = Math.max(1, deptActiveDocs.get(t.departmentId) ?? 1);
    const avgMin = deptAvgMin.get(t.departmentId) ?? 10;
    t.patientsAhead = ahead;
    t.estimatedWaitMin = Math.round(((ahead + 1) * avgMin) / activeDocCount);
    deptWaitingCounts.set(t.departmentId, ahead + 1);
  }

  const activeCalls = tokens
    .filter((t) => t.status === "calling" || t.status === "serving")
    .sort((a, b) => {
      const ta = new Date(a.calledAt ?? a.createdAt).getTime();
      const tb = new Date(b.calledAt ?? b.createdAt).getTime();
      return tb - ta;
    });

  const heldTokens = tokens.filter((t) => t.status === "hold");
  const completedTokens = tokens
    .filter((t) => t.status === "completed")
    .sort(
      (a, b) =>
        new Date(b.completedAt ?? b.createdAt).getTime() -
        new Date(a.completedAt ?? a.createdAt).getTime()
    );

  const waitSamples: number[] = [];
  const serviceSamples: number[] = [];
  for (const t of tokens) {
    if (t.calledAt) {
      const w = (new Date(t.calledAt).getTime() - new Date(t.createdAt).getTime()) / 60_000;
      if (w >= 0 && w < 300) waitSamples.push(w);
    }
    if (t.completedAt && (t.servingAt || t.calledAt)) {
      const start = new Date(t.servingAt ?? t.calledAt!).getTime();
      const s = (new Date(t.completedAt).getTime() - start) / 60_000;
      if (s >= 0 && s < 180) serviceSamples.push(s);
    }
  }

  const avg = (arr: number[], fallback: number) =>
    arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : fallback;

  const departments: Department[] = deptRows.map((d) => ({
    id: d.id,
    code: d.code,
    name: d.name,
    floor: d.floor,
    avgServiceMin: d.avgServiceMin,
    color: d.color,
    description: d.description,
    waitingCount: waitingTokens.filter((t) => t.departmentId === d.id).length,
    activeDoctors: docRows.filter((doc) => doc.departmentId === d.id && doc.status === "active")
      .length,
    completedCount: completedTokens.filter((t) => t.departmentId === d.id).length,
  }));

  const doctors: Doctor[] = docRows.map((doc) => {
    const currentToken =
      activeCalls.find((t) => t.doctorId === doc.id && t.status === "serving") ??
      activeCalls.find((t) => t.doctorId === doc.id && t.status === "calling") ??
      null;
    const docWaiting = waitingTokens.filter(
      (t) => t.doctorId === doc.id || (t.doctorId === null && t.departmentId === doc.departmentId)
    ).length;
    const completedToday = completedTokens.filter((t) => t.doctorId === doc.id).length;
    return {
      id: doc.id,
      name: doc.name,
      specialty: doc.specialty,
      departmentId: doc.departmentId,
      departmentCode: doc.department.code,
      departmentName: doc.department.name,
      cabin: doc.cabin,
      prefix: doc.prefix,
      avatarUrl: doc.avatarUrl ?? null,
      status: doc.status,
      avgConsultMin: doc.avgConsultMin,
      currentToken,
      waitingCount: docWaiting,
      completedToday,
    };
  });

  return {
    dayKey,
    updatedAt: internetNow.toISOString(),
    stats: {
      totalToday: tokens.length,
      waiting: waitingTokens.length,
      calling: tokens.filter((t) => t.status === "calling").length,
      serving: tokens.filter((t) => t.status === "serving").length,
      hold: heldTokens.length,
      completed: completedTokens.length,
      emergencyActive: tokens.filter(
        (t) =>
          t.priority === "emergency" &&
          (t.status === "waiting" || t.status === "calling" || t.status === "serving")
      ).length,
      activeDoctors: doctors.filter((d) => d.status === "active").length,
      totalDoctors: doctors.length,
      avgWaitMin: avg(waitSamples, 12),
      avgServiceMin: avg(serviceSamples, 10),
    },
    departments,
    doctors,
    activeCalls,
    waitingTokens,
    heldTokens,
    recentCompleted: completedTokens.slice(0, 12),
    tokens,
  };
}

export async function getTokenByNumber(tokenNumber: string): Promise<Token | null> {
  const snapshot = await getSnapshot();
  const normalized = tokenNumber.trim().toUpperCase();
  return snapshot.tokens.find((t) => t.tokenNumber.toUpperCase() === normalized) ?? null;
}

export interface IssueTokenInput {
  departmentId: string;
  doctorId?: string | null;
  patientName: string;
  patientPhone?: string;
  patientType?: "new" | "existing";
  patientAge?: number | null;
  patientGender?: string;
  opNumber?: string;
  reason?: string;
  priority?: TokenPriority;
  requestedPriority?: TokenPriority | null;
  urgencyNote?: string;
  priorityStatus?: PriorityRequestStatus;
  idempotencyKey?: string;
}

const ALLOWED_TRANSITIONS: Record<TokenStatus, TokenStatus[]> = {
  waiting: ["calling", "hold", "skipped", "completed"],
  calling: ["serving", "calling", "hold", "completed", "skipped"],
  serving: ["completed", "hold", "calling"],
  hold: ["waiting", "calling", "skipped"],
  completed: ["waiting", "calling"],
  skipped: ["waiting"],
};

export class QueueError extends Error {
  constructor(
    message: string,
    public readonly code: "VALIDATION_ERROR" | "NOT_FOUND" | "CONFLICT",
    public readonly status: number
  ) {
    super(message);
  }
}

export async function issueToken(input: IssueTokenInput): Promise<Token> {
  const now = await getInternetNow();
  const dayKey = getInternetDayKey(now);

  // Deduplicate retried/double-tapped requests using the client's Idempotency-Key
  const cleanKey = input.idempotencyKey?.trim() || null;
  if (cleanKey) {
    const existingByKey = await prisma.token.findUnique({
      where: { idempotencyKey: cleanKey },
      select: { tokenNumber: true },
    });
    if (existingByKey) {
      const existingToken = await getTokenByNumber(existingByKey.tokenNumber);
      if (existingToken) return existingToken;
    }
  }

  const dept = await prisma.department.findUnique({ where: { id: input.departmentId } });
  if (!dept) {
    throw new QueueError("Department not found", "NOT_FOUND", 404);
  }

  let assignedDoctorId: string | null = input.doctorId || null;
  if (!assignedDoctorId) {
    const activeDocs = await prisma.doctor.findMany({
      where: { departmentId: dept.id, status: "active" },
      include: {
        tokens: {
          where: {
            dayKey,
            status: { in: ["waiting", "calling", "serving"] },
          },
          select: { id: true },
        },
      },
      orderBy: { cabin: "asc" },
    });

    if (activeDocs.length > 0) {
      activeDocs.sort((a, b) => a.tokens.length - b.tokens.length);
      assignedDoctorId = activeDocs[0].id;
    } else {
      const anyDoc = await prisma.doctor.findFirst({ where: { departmentId: dept.id } });
      assignedDoctorId = anyDoc?.id ?? null;
    }
  }

  const priority: TokenPriority = input.priority ?? "normal";
  // Duplicate active booking guard: prevent the same phone from holding 2 active tokens for the same doctor today
  // Normalize digits in JS so formatted numbers like "+91 98765 43210" match cleanly
  const phoneDigits = (input.patientPhone || "").replace(/\D/g, "");
  if (phoneDigits.length >= 10) {
    const last10 = phoneDigits.slice(-10);
    const candidates = await prisma.token.findMany({
      where: {
        dayKey,
        status: { in: ["waiting", "calling", "serving"] },
        patientPhone: { not: null },
        ...(assignedDoctorId ? { doctorId: assignedDoctorId } : { departmentId: dept.id }),
      },
      select: { tokenNumber: true, patientPhone: true },
    });
    const duplicate = candidates.find((c) => {
      const d = (c.patientPhone || "").replace(/\D/g, "");
      return d.length >= 10 && d.slice(-10) === last10;
    });
    if (duplicate) {
      throw new QueueError(
        `You already have an active token (${duplicate.tokenNumber}) for this doctor today.`,
        "CONFLICT",
        409
      );
    }
  }

  // Derive a single easy-to-remember English letter per doctor (e.g., "Dr. Ananya" -> "A")
  const deriveDoctorLetter = (name: string): string => {
    const cleaned = name.replace(/^\s*dr\.?\s+/i, "").trim().toUpperCase();
    const match = cleaned.match(/[A-Z]/);
    return match ? match[0] : "";
  };

  let tokenNumber = "";
  let tokenPrefix = dept.code;
  if (assignedDoctorId) {
    const docForPrefix = await prisma.doctor.findUnique({
      where: { id: assignedDoctorId },
      select: { name: true, prefix: true, status: true },
    });
    if (docForPrefix?.status === "offline") {
      throw new QueueError(
        `${docForPrefix.name} is currently Off Duty and not accepting new tokens.`,
        "CONFLICT",
        409
      );
    }
    const cleanPrefix = docForPrefix?.prefix
      ?.trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 6);
    if (cleanPrefix) {
      tokenPrefix = cleanPrefix;
    } else if (docForPrefix?.name) {
      tokenPrefix = deriveDoctorLetter(docForPrefix.name) || dept.code;
    }
  }

  // Atomic transaction + retry if two patients hit the same sequence simultaneously
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const created = await prisma.$transaction(async (tx) => {
        const maxAgg = await tx.token.aggregate({
          where: { departmentId: dept.id, dayKey },
          _max: { sequence: true },
        });
        const nextSeq = (maxAgg._max.sequence ?? 0) + 1;

        // Per-doctor display sequence so each doctor starts cleanly at A-001, R-001, etc.
        let displaySeq = nextSeq;
        if (assignedDoctorId) {
          const docCount = await tx.token.count({
            where: { doctorId: assignedDoctorId, dayKey },
          });
          displaySeq = docCount + 1;
        }
        const nextNumber = `${tokenPrefix}-${String(displaySeq).padStart(3, "0")}`;

        return tx.token.create({
          data: {
            tokenNumber: nextNumber,
            idempotencyKey: cleanKey,
            sequence: nextSeq,
            departmentId: dept.id,
            doctorId: assignedDoctorId,
            patientName: input.patientName.trim(),
            patientPhone: input.patientPhone?.trim() || null,
            patientType: input.patientType === "existing" ? "existing" : "new",
            patientAge:
              input.patientAge !== undefined &&
              input.patientAge !== null &&
              Number.isFinite(Number(input.patientAge))
                ? Number(input.patientAge)
                : null,
            patientGender: input.patientGender?.trim() || null,
            opNumber: input.opNumber?.trim() || null,
            reason: input.reason?.trim() || null,
            priority,
            requestedPriority: input.requestedPriority ?? null,
            urgencyNote: input.urgencyNote?.trim().slice(0, 160) || null,
            priorityStatus: input.priorityStatus ?? "none",
            status: "waiting",
            recallCount: 0,
            createdAt: now,
            dayKey,
          },
          select: { tokenNumber: true },
        });
      });

      tokenNumber = created.tokenNumber;
      break;
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === "P2002" && cleanKey) {
        const existingByKey = await prisma.token.findUnique({
          where: { idempotencyKey: cleanKey },
          select: { tokenNumber: true },
        });
        if (existingByKey) {
          const existingToken = await getTokenByNumber(existingByKey.tokenNumber);
          if (existingToken) return existingToken;
        }
      }
      if (code === "P2002" && attempt < 4) {
        continue;
      }
      throw err;
    }
  }

  if (!tokenNumber) {
    throw new QueueError("Could not allocate a token number. Please retry.", "CONFLICT", 409);
  }

  emitQueueEvent({
    type: "queue_updated",
    tokenNumber,
    departmentName: dept.name,
    priority,
  });

  const created = await getTokenByNumber(tokenNumber);
  if (!created) throw new Error("Failed to read created token");
  return created;
}

export async function callNextToken(
  doctorId: string,
  completeCurrent = true,
  note?: string
): Promise<Token | null> {
  const now = await getInternetNow();
  const dayKey = getInternetDayKey(now);

  const doctor = await prisma.doctor.findUnique({
    where: { id: doctorId },
    include: { department: { select: { name: true } } },
  });
  if (!doctor) {
    throw new Error("Doctor not found");
  }

  if (completeCurrent) {
    await prisma.token.updateMany({
      where: {
        doctorId,
        dayKey,
        status: { in: ["calling", "serving"] },
      },
      data: {
        status: "completed",
        completedAt: now,
        ...(note?.trim() ? { note: note.trim().slice(0, 600) } : {}),
      },
    });
  }

  const waiting = await prisma.token.findMany({
    where: {
      dayKey,
      status: "waiting",
      departmentId: doctor.departmentId,
      OR: [{ doctorId }, { doctorId: null }],
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

  if (waiting.length === 0) {
    emitQueueEvent({ type: "queue_updated", doctorName: doctor.name });
    return null;
  }

  waiting.sort((a, b) => {
    const pr = priorityRank(a.priority) - priorityRank(b.priority);
    if (pr !== 0) return pr;
    const docPrefA = a.doctorId === doctorId ? 0 : 1;
    const docPrefB = b.doctorId === doctorId ? 0 : 1;
    if (docPrefA !== docPrefB) return docPrefA - docPrefB;
    return a.createdAt.getTime() - b.createdAt.getTime();
  });

  const nextToken = waiting[0];

  await prisma.$transaction([
    prisma.token.update({
      where: { id: nextToken.id },
      data: { status: "calling", doctorId, calledAt: now },
    }),
    prisma.doctor.update({
      where: { id: doctorId },
      data: { status: "active" },
    }),
  ]);

  emitQueueEvent({
    type: "token_called",
    tokenNumber: nextToken.tokenNumber,
    cabin: doctor.cabin,
    doctorName: doctor.name,
    departmentName: doctor.department.name,
    priority: nextToken.priority,
  });

  return getTokenByNumber(nextToken.tokenNumber);
}

export type TokenAction =
  | "call"
  | "serve"
  | "recall"
  | "hold"
  | "resume"
  | "complete"
  | "skip";

export async function performTokenAction(
  tokenId: number,
  action: TokenAction,
  doctorId?: string,
  note?: string
): Promise<Token> {
  const now = await getInternetNow();

  const existing = await prisma.token.findUnique({
    where: { id: tokenId },
    include: { department: { select: { name: true } } },
  });
  if (!existing) {
    throw new QueueError("Token not found", "NOT_FOUND", 404);
  }

  // Server-owned state machine: reject illegal status jumps
  const targetStatusMap: Record<TokenAction, TokenStatus> = {
    call: "calling",
    recall: "calling",
    serve: "serving",
    hold: "hold",
    resume: "waiting",
    complete: "completed",
    skip: "skipped",
  };
  const targetStatus = targetStatusMap[action];
  const allowedTargets = ALLOWED_TRANSITIONS[existing.status] ?? [];
  if (!allowedTargets.includes(targetStatus)) {
    throw new QueueError(
      `Cannot transition token from "${existing.status}" to "${targetStatus}".`,
      "CONFLICT",
      409
    );
  }

  const resolvedDoctorId = doctorId ?? existing.doctorId;

  switch (action) {
    case "call": {
      if (resolvedDoctorId) {
        await prisma.token.updateMany({
          where: {
            doctorId: resolvedDoctorId,
            dayKey: existing.dayKey,
            status: { in: ["calling", "serving"] },
            id: { not: tokenId },
          },
          data: { status: "completed", completedAt: now },
        });
      }
      await prisma.token.update({
        where: { id: tokenId },
        data: { status: "calling", doctorId: resolvedDoctorId, calledAt: now },
      });
      const updated = (await getTokenByNumber(existing.tokenNumber))!;
      emitQueueEvent({
        type: "token_called",
        tokenNumber: updated.tokenNumber,
        cabin: updated.cabin,
        doctorName: updated.doctorName,
        departmentName: updated.departmentName,
        priority: updated.priority,
      });
      return updated;
    }
    case "recall": {
      await prisma.token.update({
        where: { id: tokenId },
        data: {
          status: "calling",
          recallCount: { increment: 1 },
          calledAt: now,
        },
      });
      const updated = (await getTokenByNumber(existing.tokenNumber))!;
      emitQueueEvent({
        type: "token_called",
        tokenNumber: updated.tokenNumber,
        cabin: updated.cabin,
        doctorName: updated.doctorName,
        departmentName: updated.departmentName,
        priority: updated.priority,
      });
      return updated;
    }
    case "serve": {
      await prisma.token.update({
        where: { id: tokenId },
        data: { status: "serving", servingAt: now },
      });
      break;
    }
    case "hold": {
      await prisma.token.update({
        where: { id: tokenId },
        data: { status: "hold" },
      });
      break;
    }
    case "resume": {
      await prisma.token.update({
        where: { id: tokenId },
        data: { status: "waiting", completedAt: null },
      });
      break;
    }
    case "complete": {
      await prisma.token.update({
        where: { id: tokenId },
        data: {
          status: "completed",
          completedAt: now,
          ...(note?.trim() ? { note: note.trim().slice(0, 600) } : {}),
        },
      });
      break;
    }
    case "skip": {
      await prisma.token.update({
        where: { id: tokenId },
        data: { status: "skipped", completedAt: now },
      });
      break;
    }
    default:
      throw new Error("Unsupported action");
  }

  emitQueueEvent({
    type: "queue_updated",
    tokenNumber: existing.tokenNumber,
    departmentName: existing.department.name,
  });

  return (await getTokenByNumber(existing.tokenNumber))!;
}

export async function updateTokenPriority(
  tokenId: number,
  priority: TokenPriority,
  priorityStatus?: PriorityRequestStatus
): Promise<Token> {
  const existing = await prisma.token.findUnique({
    where: { id: tokenId },
    select: { id: true, tokenNumber: true, status: true, priorityStatus: true },
  });
  if (!existing) {
    throw new QueueError("Token not found", "NOT_FOUND", 404);
  }
  if (existing.status === "completed" || existing.status === "skipped") {
    throw new QueueError(
      "Cannot change priority for a completed or skipped token.",
      "CONFLICT",
      409
    );
  }

  const nextStatus: PriorityRequestStatus =
    priorityStatus ??
    (priority === "normal"
      ? existing.priorityStatus === "pending"
        ? "declined"
        : "none"
      : "approved");

  await prisma.token.update({
    where: { id: tokenId },
    data: {
      priority,
      priorityStatus: nextStatus,
    },
  });

  const updated = (await getTokenByNumber(existing.tokenNumber))!;
  emitQueueEvent({
    type: "queue_updated",
    tokenNumber: updated.tokenNumber,
    cabin: updated.cabin,
    doctorName: updated.doctorName,
    departmentName: updated.departmentName,
    priority: updated.priority,
  });
  return updated;
}

export async function updateDoctorStatus(doctorId: string, status: DoctorStatus) {
  await prisma.doctor.update({
    where: { id: doctorId },
    data: { status },
  });
  emitQueueEvent({ type: "doctor_updated" });
}

export async function updateDoctorAvatar(doctorId: string, avatarUrl: string | null) {
  await prisma.doctor.update({
    where: { id: doctorId },
    data: { avatarUrl },
  });
  emitQueueEvent({ type: "doctor_updated" });
}

export async function updateDoctorDetails(
  doctorId: string,
  input: {
    status?: DoctorStatus;
    cabin?: string;
    name?: string;
    specialty?: string;
    departmentId?: string;
    prefix?: string | null;
    avgConsultMin?: number;
  }
) {
  const data: Record<string, unknown> = {};
  if (input.status && ["active", "break", "offline"].includes(input.status)) {
    data.status = input.status;
  }
  if (typeof input.cabin === "string" && input.cabin.trim()) {
    data.cabin = input.cabin.trim();
  }
  if (typeof input.name === "string" && input.name.trim()) {
    data.name = input.name.trim();
  }
  if (typeof input.specialty === "string" && input.specialty.trim()) {
    data.specialty = input.specialty.trim();
  }
  if (typeof input.departmentId === "string" && input.departmentId.trim()) {
    data.departmentId = input.departmentId.trim();
  }
  if (input.prefix !== undefined) {
    const clean =
      typeof input.prefix === "string"
        ? input.prefix
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, "")
            .slice(0, 6)
        : "";
    data.prefix = clean || null;
  }
  if (typeof input.avgConsultMin === "number" && Number.isFinite(input.avgConsultMin)) {
    data.avgConsultMin = Math.max(1, Math.min(120, Math.round(input.avgConsultMin)));
  }
  if (Object.keys(data).length === 0) {
    throw new Error("No valid fields provided to update");
  }
  await prisma.doctor.update({
    where: { id: doctorId },
    data,
  });
  emitQueueEvent({ type: "doctor_updated" });
}

export async function deleteDoctor(doctorId: string) {
  await prisma.$transaction([
    // Remove linked doctor login accounts (sessions/accounts cascade)
    prisma.user.deleteMany({
      where: { doctorId, role: "doctor" },
    }),
    // Safety net: unlink any non-doctor account referencing this doctor
    prisma.user.updateMany({
      where: { doctorId },
      data: { doctorId: null },
    }),
    prisma.doctor.delete({
      where: { id: doctorId },
    }),
  ]);
  emitQueueEvent({ type: "doctor_updated" });
}
export async function addDepartment(input: {
  code: string;
  name: string;
  floor: string;
  avgServiceMin: number;
  color: string;
  description?: string;
}) {
  const code = input.code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 5);
  if (!code || !input.name.trim()) {
    throw new Error("Department code and name are required");
  }
  const created = await prisma.department.create({
    data: {
      code,
      name: input.name.trim(),
      floor: input.floor.trim() || "Ground Floor",
      avgServiceMin: Math.max(1, Math.min(120, Number(input.avgServiceMin) || 10)),
      color: input.color || "#0B6E69",
      description: input.description?.trim() || "",
    },
  });
  emitQueueEvent({ type: "queue_updated" });
  return created.id;
}

export async function deleteDepartment(departmentId: string) {
  const docCount = await prisma.doctor.count({
    where: { departmentId },
  });
  if (docCount > 0) {
    throw new QueueError(
      `Reassign ${docCount} ${docCount === 1 ? "doctor" : "doctors"} before deleting this department.`,
      "CONFLICT",
      409
    );
  }
  await prisma.department.delete({
    where: { id: departmentId },
  });
  emitQueueEvent({ type: "queue_updated" });
}

export async function addDoctor(input: {
  name: string;
  specialty: string;
  departmentId: string;
  cabin: string;
  prefix?: string;
  avgConsultMin?: number;
}) {
  if (!input.name.trim() || !input.departmentId || !input.cabin.trim()) {
    throw new Error("Doctor name, department, and cabin are required");
  }
  const existingDocs = await prisma.doctor.findMany({
    select: { name: true, prefix: true },
  });
  const existingPrefixes = existingDocs.map((d) =>
    d.prefix ? d.prefix : pickUniqueDoctorPrefix(d.name, [])
  );
  const cleanPrefix = pickNextAlphabetPrefix(existingPrefixes, input.prefix);
  const created = await prisma.doctor.create({
    data: {
      name: input.name.trim(),
      specialty: input.specialty.trim() || "Consultant",
      departmentId: input.departmentId,
      cabin: input.cabin.trim(),
      prefix: cleanPrefix,
      status: "active",
      avgConsultMin: Math.max(1, Math.min(120, Number(input.avgConsultMin) || 10)),
    },
  });
  emitQueueEvent({ type: "doctor_updated" });
  return created.id;
}

export async function resetDemoData() {
  await prisma.$transaction([
    prisma.token.deleteMany(),
    prisma.doctor.deleteMany(),
    prisma.department.deleteMany(),
  ]);
  await seedHospitalData(prisma);
  emitQueueEvent({ type: "reset" });
}
