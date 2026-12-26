import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as typeof globalThis & {
  __medicueqPrisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.__medicueqPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__medicueqPrisma = prisma;
}
