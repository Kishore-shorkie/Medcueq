import { PrismaClient, type TokenPriority, type TokenStatus } from "@prisma/client";

const prisma = new PrismaClient();

export function getDayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function seedHospitalData(client: PrismaClient = prisma) {
  const dayKey = getDayKey();
  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60_000);

  const departments = [
    {
      id: "dept-gen",
      code: "GEN",
      name: "General Medicine",
      floor: "Ground Floor · Wing A",
      avgServiceMin: 8,
      color: "#0B6E69",
      description: "Primary consultations, fever, routine checkups & referrals",
    },
    {
      id: "dept-car",
      code: "CAR",
      name: "Cardiology",
      floor: "2nd Floor · Wing B",
      avgServiceMin: 14,
      color: "#1D4ED8",
      description: "Heart evaluations, ECG review & hypertension care",
    },
    {
      id: "dept-ped",
      code: "PED",
      name: "Pediatrics",
      floor: "1st Floor · Wing A",
      avgServiceMin: 10,
      color: "#7C3AED",
      description: "Infant, child & adolescent outpatient care",
    },
    {
      id: "dept-ort",
      code: "ORT",
      name: "Orthopedics",
      floor: "1st Floor · Wing C",
      avgServiceMin: 12,
      color: "#0369A1",
      description: "Joints, fractures, sports injuries & mobility clinics",
    },
    {
      id: "dept-emr",
      code: "EMR",
      name: "Emergency Triage",
      floor: "Ground Floor · Fast Track",
      avgServiceMin: 6,
      color: "#C2410C",
      description: "Immediate stabilization & urgent priority assessments",
    },
  ];

  for (const dept of departments) {
    await client.department.upsert({
      where: { id: dept.id },
      update: dept,
      create: dept,
    });
  }

  const doctors = [
    {
      id: "doc-mehta",
      name: "Dr. Ananya Mehta",
      specialty: "Internal Medicine",
      departmentId: "dept-gen",
      cabin: "Cabin 101",
      status: "active" as const,
      avgConsultMin: 8,
    },
    {
      id: "doc-nair",
      name: "Dr. Rohan Nair",
      specialty: "Family Physician",
      departmentId: "dept-gen",
      cabin: "Cabin 102",
      status: "active" as const,
      avgConsultMin: 9,
    },
    {
      id: "doc-kapoor",
      name: "Dr. Vikram Kapoor",
      specialty: "Interventional Cardiology",
      departmentId: "dept-car",
      cabin: "Cabin 204",
      status: "active" as const,
      avgConsultMin: 14,
    },
    {
      id: "doc-rao",
      name: "Dr. Meera Rao",
      specialty: "Pediatrician",
      departmentId: "dept-ped",
      cabin: "Cabin 112",
      status: "active" as const,
      avgConsultMin: 10,
    },
    {
      id: "doc-iyer",
      name: "Dr. Karthik Iyer",
      specialty: "Orthopedic Surgeon",
      departmentId: "dept-ort",
      cabin: "Cabin 118",
      status: "break" as const,
      avgConsultMin: 12,
    },
    {
      id: "doc-desai",
      name: "Dr. Priya Desai",
      specialty: "Emergency Medicine",
      departmentId: "dept-emr",
      cabin: "Triage Bay 1",
      status: "active" as const,
      avgConsultMin: 6,
    },
  ];

  for (const doc of doctors) {
    await client.doctor.upsert({
      where: { id: doc.id },
      update: doc,
      create: doc,
    });
  }

  const existingTokens = await client.token.count({ where: { dayKey } });
  if (existingTokens > 0) {
    return;
  }

  const sampleTokens: Array<{
    num: string;
    seq: number;
    dept: string;
    doc: string | null;
    name: string;
    phone: string;
    reason: string;
    priority: TokenPriority;
    status: TokenStatus;
    created: number;
    called?: number;
    serving?: number;
    completed?: number;
  }> = [
    { num: "GEN-001", seq: 1, dept: "dept-gen", doc: "doc-mehta", name: "Suresh Kulkarni", phone: "98201 11201", reason: "BP follow-up", priority: "normal", status: "completed", created: 85, called: 75, serving: 74, completed: 65 },
    { num: "GEN-002", seq: 2, dept: "dept-gen", doc: "doc-nair", name: "Kavita Sharma", phone: "98201 11202", reason: "Seasonal cold", priority: "normal", status: "completed", created: 78, called: 68, serving: 67, completed: 58 },
    { num: "CAR-001", seq: 1, dept: "dept-car", doc: "doc-kapoor", name: "Ramesh Menon", phone: "98201 11203", reason: "ECG review", priority: "priority", status: "completed", created: 70, called: 60, serving: 59, completed: 45 },
    { num: "PED-001", seq: 1, dept: "dept-ped", doc: "doc-rao", name: "Aarav Patel", phone: "98201 11204", reason: "Vaccination", priority: "normal", status: "completed", created: 60, called: 50, serving: 49, completed: 38 },

    { num: "GEN-003", seq: 3, dept: "dept-gen", doc: "doc-mehta", name: "Deepak Joshi", phone: "98201 11205", reason: "Persistent cough", priority: "normal", status: "calling", created: 42, called: 2 },
    { num: "CAR-002", seq: 2, dept: "dept-car", doc: "doc-kapoor", name: "Lakshmi Sundaram", phone: "98201 11206", reason: "Chest discomfort", priority: "priority", status: "serving", created: 36, called: 10, serving: 8 },
    { num: "PED-002", seq: 2, dept: "dept-ped", doc: "doc-rao", name: "Diya Verma", phone: "98201 11207", reason: "Fever & ear ache", priority: "normal", status: "calling", created: 31, called: 1 },
    { num: "EMR-001", seq: 1, dept: "dept-emr", doc: "doc-desai", name: "Arjun Malhotra", phone: "98201 11208", reason: "Acute asthma attack", priority: "emergency", status: "serving", created: 15, called: 13, serving: 12 },

    { num: "GEN-004", seq: 4, dept: "dept-gen", doc: "doc-nair", name: "Neha Gupta", phone: "98201 11209", reason: "Lab slip pending", priority: "normal", status: "hold", created: 34, called: 18 },

    { num: "GEN-005", seq: 5, dept: "dept-gen", doc: "doc-mehta", name: "Siddharth Rao", phone: "98201 11210", reason: "General checkup", priority: "normal", status: "waiting", created: 24 },
    { num: "GEN-006", seq: 6, dept: "dept-gen", doc: "doc-nair", name: "Farida Khan", phone: "98201 11211", reason: "Thyroid review", priority: "priority", status: "waiting", created: 20 },
    { num: "GEN-007", seq: 7, dept: "dept-gen", doc: "doc-mehta", name: "Manoj Tiwari", phone: "98201 11212", reason: "Headache & fatigue", priority: "normal", status: "waiting", created: 14 },
    { num: "CAR-003", seq: 3, dept: "dept-car", doc: "doc-kapoor", name: "Sunita Reddy", phone: "98201 11213", reason: "Echo report review", priority: "normal", status: "waiting", created: 22 },
    { num: "CAR-004", seq: 4, dept: "dept-car", doc: "doc-kapoor", name: "Prakash Bansal", phone: "98201 11214", reason: "High blood pressure", priority: "normal", status: "waiting", created: 11 },
    { num: "PED-003", seq: 3, dept: "dept-ped", doc: "doc-rao", name: "Kabir Singhania", phone: "98201 11215", reason: "Annual growth check", priority: "normal", status: "waiting", created: 16 },
    { num: "ORT-001", seq: 1, dept: "dept-ort", doc: "doc-iyer", name: "Vikash Choudhary", phone: "98201 11216", reason: "Sprained ankle", priority: "normal", status: "waiting", created: 19 },
    { num: "EMR-002", seq: 2, dept: "dept-emr", doc: "doc-desai", name: "Shruti Hegde", phone: "98201 11217", reason: "Severe allergic rash", priority: "emergency", status: "waiting", created: 5 },
  ];

  await client.token.createMany({
    data: sampleTokens.map((t) => ({
      tokenNumber: t.num,
      sequence: t.seq,
      departmentId: t.dept,
      doctorId: t.doc,
      patientName: t.name,
      patientPhone: t.phone,
      reason: t.reason,
      priority: t.priority,
      status: t.status,
      recallCount: 0,
      createdAt: minsAgo(t.created),
      calledAt: t.called !== undefined ? minsAgo(t.called) : null,
      servingAt: t.serving !== undefined ? minsAgo(t.serving) : null,
      completedAt: t.completed !== undefined ? minsAgo(t.completed) : null,
      dayKey,
    })),
  });
}

async function main() {
  await seedHospitalData(prisma);
  console.log("MediCueQ database seeded successfully.");
}

// Run only when executed directly via `tsx prisma/seed.ts`
if (require.main === module) {
  main()
    .catch((err) => {
      console.error(err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
