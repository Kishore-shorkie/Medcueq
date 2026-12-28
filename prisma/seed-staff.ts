import { auth } from "../src/lib/auth";
import { prisma } from "../src/lib/prisma";

interface SeedAccount {
  name: string;
  email: string;
  role: "admin" | "doctor" | "receptionist";
  doctorId?: string;
}

const DEFAULT_STAFF_PASSWORD =
  process.env.SEED_STAFF_PASSWORD || "Medcueq@2026";

const STAFF_ACCOUNTS: SeedAccount[] = [
  {
    name: "Clinic Admin",
    email: process.env.SEED_ADMIN_EMAIL || "admin@medcueq.com",
    role: "admin",
  },
  {
    name: "Reception Desk",
    email: process.env.SEED_RECEPTION_EMAIL || "reception@medcueq.com",
    role: "receptionist",
  },
  {
    name: "Dr. Kumar",
    email: process.env.SEED_DOCTOR_EMAIL || "dr.kumar@medcueq.com",
    role: "doctor",
    doctorId: "doc-kumar",
  },
];

async function main() {
  for (const acc of STAFF_ACCOUNTS) {
    const existing = await prisma.user.findUnique({
      where: { email: acc.email },
    });
    if (existing) {
      await prisma.user.update({
        where: { id: existing.id },
        data: { role: acc.role, doctorId: acc.doctorId ?? null },
      });
      console.log(`Updated role for existing staff account: ${acc.email} (${acc.role})`);
      continue;
    }

    const res = await auth.api.signUpEmail({
      body: {
        name: acc.name,
        email: acc.email,
        password: DEFAULT_STAFF_PASSWORD,
      },
    });

    if (res?.user?.id) {
      await prisma.user.update({
        where: { id: res.user.id },
        data: { role: acc.role, doctorId: acc.doctorId ?? null },
      });
      console.log(`Created staff account: ${acc.email} (${acc.role})`);
    }
  }

  console.log("Staff accounts seeded. Change default passwords before hospital launch.");
}

main()
  .catch((err) => {
    console.error("Failed to seed staff accounts:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
