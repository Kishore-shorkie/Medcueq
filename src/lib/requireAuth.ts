import { NextResponse } from "next/server";
import { auth, type StaffRole } from "@/lib/auth";

export interface AuthenticatedStaff {
  userId: string;
  email: string;
  name: string;
  role: StaffRole;
  doctorId: string | null;
}

/**
 * Enforces server-side Better Auth session & RBAC checks on protected API routes.
 * Returns `{ staff }` on success or `{ response }` (401/403 JSON with no-store).
 */
export async function requireStaffRole(
  req: Request,
  allowedRoles: StaffRole[]
): Promise<
  | { staff: AuthenticatedStaff; response?: never }
  | { staff?: never; response: NextResponse }
> {
  try {
    const session = await auth.api.getSession({
      headers: req.headers,
    });

    if (!session?.user) {
      return {
        response: NextResponse.json(
          { error: "Authentication required. Please sign in.", code: "UNAUTHORIZED" },
          { status: 401, headers: { "Cache-Control": "no-store" } }
        ),
      };
    }

    const rawRole = (session.user as { role?: string }).role ?? "receptionist";
    const role: StaffRole =
      rawRole === "admin" || rawRole === "doctor" || rawRole === "receptionist"
        ? rawRole
        : "receptionist";

    if (!allowedRoles.includes(role)) {
      return {
        response: NextResponse.json(
          { error: "You do not have permission for this action.", code: "FORBIDDEN" },
          { status: 403, headers: { "Cache-Control": "no-store" } }
        ),
      };
    }

    return {
      staff: {
        userId: session.user.id,
        email: session.user.email,
        name: session.user.name,
        role,
        doctorId: (session.user as { doctorId?: string | null }).doctorId ?? null,
      },
    };
  } catch {
    return {
      response: NextResponse.json(
        { error: "Unable to verify session.", code: "UNAUTHORIZED" },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }
}
