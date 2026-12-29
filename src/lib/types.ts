export type DoctorStatus = "active" | "break" | "offline";

export type TokenStatus =
  | "waiting"
  | "calling"
  | "serving"
  | "hold"
  | "completed"
  | "skipped";

export type TokenPriority = "normal" | "priority" | "emergency";

export type PriorityRequestStatus = "none" | "pending" | "approved" | "declined";

export interface Department {
  id: string;
  code: string;
  name: string;
  floor: string;
  avgServiceMin: number;
  color: string;
  description: string;
  waitingCount?: number;
  activeDoctors?: number;
  completedCount?: number;
}

export interface Doctor {
  id: string;
  name: string;
  specialty: string;
  departmentId: string;
  departmentCode?: string;
  departmentName?: string;
  cabin: string;
  prefix?: string | null;
  avatarUrl?: string | null;
  status: DoctorStatus;
  avgConsultMin: number;
  currentToken?: Token | null;
  waitingCount?: number;
  completedToday?: number;
}

export interface Token {
  id: number;
  tokenNumber: string;
  sequence: number;
  departmentId: string;
  departmentCode: string;
  departmentName: string;
  departmentColor: string;
  floor: string;
  doctorId: string | null;
  doctorName: string | null;
  cabin: string | null;
  patientName: string;
  patientPhone: string | null;
  patientType?: "new" | "existing";
  patientAge?: number | null;
  patientGender?: string | null;
  opNumber?: string | null;
  reason: string | null;
  note?: string | null;
  priority: TokenPriority;
  requestedPriority?: TokenPriority | null;
  urgencyNote?: string | null;
  priorityStatus?: PriorityRequestStatus;
  status: TokenStatus;
  recallCount: number;
  steppingOutUntil?: string | null;
  nearCabinAt?: string | null;
  createdAt: string;
  calledAt: string | null;
  servingAt: string | null;
  completedAt: string | null;
  dayKey: string;
  patientsAhead?: number;
  estimatedWaitMin?: number;
}

export interface DashboardStats {
  totalToday: number;
  waiting: number;
  calling: number;
  serving: number;
  hold: number;
  completed: number;
  emergencyActive: number;
  activeDoctors: number;
  totalDoctors: number;
  avgWaitMin: number;
  avgServiceMin: number;
}

export interface QueueSnapshot {
  dayKey: string;
  updatedAt: string;
  stats: DashboardStats;
  departments: Department[];
  doctors: Doctor[];
  activeCalls: Token[];
  waitingTokens: Token[];
  heldTokens: Token[];
  recentCompleted: Token[];
  tokens: Token[];
}
