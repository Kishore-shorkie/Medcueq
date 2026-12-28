import type { DoctorStatus } from "@/lib/types";

export interface PortalDoctorAccount {
  id: string;
  name: string;
  role: string;
  hours: string;
  cabin: string;
  username: string;
  password: string;
  prefix: string;
  status: DoctorStatus;
  attendedCount: number;
}

export interface PatientReportRow {
  token: string;
  patientName: string;
  doctorName: string;
  cabin: string;
  reason: string;
  note?: string;
  dateIso: string;
  completedAt: string;
  status: "Completed" | "Skipped" | "Waiting";
  waitMin: number;
}

export const ADMIN_CREDENTIALS = {
  username: "admin@medcueq.com",
  password: "Admin@123",
};

export const DEFAULT_PORTAL_DOCTORS: PortalDoctorAccount[] = [
  {
    id: "doc-kumar",
    name: "Dr. Kumar",
    role: "Dental Specialist",
    hours: "09:00 AM – 01:00 PM",
    cabin: "Cabin 2",
    username: "dr.kumar@abcare.com",
    password: "Doctor@123",
    prefix: "D-",
    status: "active",
    attendedCount: 28,
  },
  {
    id: "doc-priya",
    name: "Dr. Priya",
    role: "Dental Surgeon",
    hours: "10:00 AM – 02:00 PM",
    cabin: "Cabin 3",
    username: "dr.priya@abcare.com",
    password: "Doctor@123",
    prefix: "P-",
    status: "active",
    attendedCount: 14,
  },
];

export const DEFAULT_PATIENT_REPORTS: PatientReportRow[] = [
  {
    token: "D-018",
    patientName: "Karthik R.",
    doctorName: "Dr. Kumar",
    cabin: "Cabin 2",
    reason: "Tooth pain & sensitivity",
    dateIso: "2026-12-27",
    completedAt: "11:32 AM",
    status: "Completed",
    waitMin: 14,
  },
  {
    token: "D-017",
    patientName: "Suresh K.",
    doctorName: "Dr. Kumar",
    cabin: "Cabin 2",
    reason: "Upper jaw soreness",
    dateIso: "2026-12-27",
    completedAt: "11:02 AM",
    status: "Completed",
    waitMin: 18,
  },
  {
    token: "P-014",
    patientName: "Anitha M.",
    doctorName: "Dr. Priya",
    cabin: "Cabin 3",
    reason: "Root canal follow-up",
    dateIso: "2026-12-27",
    completedAt: "10:50 AM",
    status: "Completed",
    waitMin: 12,
  },
  {
    token: "D-016",
    patientName: "Divya S.",
    doctorName: "Dr. Kumar",
    cabin: "Cabin 2",
    reason: "Crown placement review",
    dateIso: "2026-12-27",
    completedAt: "10:38 AM",
    status: "Completed",
    waitMin: 16,
  },
  {
    token: "P-013",
    patientName: "Harish V.",
    doctorName: "Dr. Priya",
    cabin: "Cabin 3",
    reason: "Dental scaling & polish",
    dateIso: "2026-12-26",
    completedAt: "04:20 PM",
    status: "Completed",
    waitMin: 11,
  },
  {
    token: "D-015",
    patientName: "Ramesh V.",
    doctorName: "Dr. Kumar",
    cabin: "Cabin 2",
    reason: "Routine dental check-up",
    dateIso: "2026-12-15",
    completedAt: "03:45 PM",
    status: "Completed",
    waitMin: 15,
  },
];

export interface ClinicBookingStatus {
  clinicName?: string;
  clinicLocation?: string;
  clinicTagline?: string;
  supportPhone?: string;
  isOpen: boolean;
  reason: string;
  message: string;
  reopenInfo: string;
  updatedAt: string;
}

export const DEFAULT_CLINIC_BOOKING_STATUS: ClinicBookingStatus = {
  clinicName: "Apollo City OPD",
  clinicLocation: "Chennai",
  clinicTagline: "Your health. Our priority.",
  supportPhone: "Extension 101",
  isOpen: true,
  reason: "Public Holiday",
  message:
    "The clinic is closed today for a scheduled holiday. Online token booking is temporarily paused.",
  reopenInfo: "Reopens tomorrow at 09:00 AM",
  updatedAt: "",
};

const CLINIC_BOOKING_KEY = "medcueq_clinic_booking_status_v1";

export function loadClinicBookingStatus(): ClinicBookingStatus {
  if (typeof window === "undefined") return DEFAULT_CLINIC_BOOKING_STATUS;
  try {
    const raw = window.localStorage.getItem(CLINIC_BOOKING_KEY);
    if (!raw) return DEFAULT_CLINIC_BOOKING_STATUS;
    const parsed = JSON.parse(raw) as Partial<ClinicBookingStatus>;
    return {
      ...DEFAULT_CLINIC_BOOKING_STATUS,
      ...parsed,
      isOpen: typeof parsed.isOpen === "boolean" ? parsed.isOpen : true,
    };
  } catch {
    return DEFAULT_CLINIC_BOOKING_STATUS;
  }
}

export function saveClinicBookingStatus(status: ClinicBookingStatus) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CLINIC_BOOKING_KEY, JSON.stringify(status));
    window.dispatchEvent(
      new CustomEvent("medcueq:booking-status", { detail: status })
    );
  } catch {
    // ignore storage quota errors
  }
}

const DOCTORS_STORAGE_KEY = "medcueq_portal_doctors_v1";
const ADMIN_SESSION_KEY = "medcueq_admin_session_v1";
const DOCTOR_SESSION_KEY = "medcueq_doctor_session_v1";

export function loadPortalDoctors(): PortalDoctorAccount[] {
  if (typeof window === "undefined") return DEFAULT_PORTAL_DOCTORS;
  try {
    const raw = window.localStorage.getItem(DOCTORS_STORAGE_KEY);
    if (!raw) return DEFAULT_PORTAL_DOCTORS;
    const parsed = JSON.parse(raw) as PortalDoctorAccount[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_PORTAL_DOCTORS;
  } catch {
    return DEFAULT_PORTAL_DOCTORS;
  }
}

export function savePortalDoctors(doctors: PortalDoctorAccount[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DOCTORS_STORAGE_KEY, JSON.stringify(doctors));
  } catch {
    // ignore storage quota errors
  }
}

export function getAdminSession(): boolean {
  if (typeof window === "undefined") return false;
  return window.sessionStorage.getItem(ADMIN_SESSION_KEY) === "authenticated";
}

export function setAdminSession(authenticated: boolean) {
  if (typeof window === "undefined") return;
  if (authenticated) {
    window.sessionStorage.setItem(ADMIN_SESSION_KEY, "authenticated");
  } else {
    window.sessionStorage.removeItem(ADMIN_SESSION_KEY);
  }
}

export function getDoctorSessionId(): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(DOCTOR_SESSION_KEY);
}

export function setDoctorSessionId(doctorId: string | null) {
  if (typeof window === "undefined") return;
  if (doctorId) {
    window.sessionStorage.setItem(DOCTOR_SESSION_KEY, doctorId);
  } else {
    window.sessionStorage.removeItem(DOCTOR_SESSION_KEY);
  }
}

export function downloadExcelReport(
  filename: string,
  title: string,
  rows: PatientReportRow[]
) {
  const escapeHtml = (val: string) =>
    val
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");

  // Partition rows doctor-wise so each doctor's patients are grouped together
  const grouped = new Map<string, PatientReportRow[]>();
  for (const r of rows) {
    const key = r.doctorName || "Unassigned";
    const list = grouped.get(key) ?? [];
    list.push(r);
    grouped.set(key, list);
  }

  const sections = Array.from(grouped.entries())
    .map(([doctorName, docRows]) => {
      const tableRows = docRows
        .map(
          (r) => `
      <tr>
        <td>${escapeHtml(r.token)}</td>
        <td>${escapeHtml(r.patientName)}</td>
        <td>${escapeHtml(r.cabin)}</td>
        <td>${escapeHtml(r.reason)}</td>
        <td>${escapeHtml(r.note || "—")}</td>
        <td>${escapeHtml(r.dateIso)}</td>
        <td>${escapeHtml(r.completedAt)}</td>
        <td>${r.waitMin} min</td>
        <td>${escapeHtml(r.status)}</td>
      </tr>`
        )
        .join("");

      return `
        <h3 style="margin-top:16px;color:#17365d;">${escapeHtml(doctorName)} (${docRows.length} patients)</h3>
        <table border="1" cellspacing="0" cellpadding="6">
          <thead>
            <tr style="background:#0E74E8;color:#FFFFFF;font-weight:bold;">
              <th>Token</th>
              <th>Patient</th>
              <th>Cabin</th>
              <th>Reason</th>
              <th>Quick Doctor Note</th>
              <th>Date</th>
              <th>Completed At</th>
              <th>Wait Time</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>${tableRows}</tbody>
        </table>`;
    })
    .join("");

  const html = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:x="urn:schemas-microsoft-com:office:excel"
          xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="utf-8" /></head>
      <body>
        <h2>${escapeHtml(title)}</h2>
        ${sections || "<p>No records matched this filter.</p>"}
      </body>
    </html>`;

  const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".xls") ? filename : `${filename}.xls`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Generates a valid PDF 1.4 file directly in the browser, partitioned doctor-wise with Quick Doctor Notes.
 */
export function downloadPdfReport(
  filename: string,
  title: string,
  subtitle: string,
  rows: PatientReportRow[]
) {
  const escapePdfText = (input: string) =>
    input
      .replace(/[^\x20-\x7E]/g, "-")
      .replaceAll("\\", "\\\\")
      .replaceAll("(", "\\(")
      .replaceAll(")", "\\)");

  const grouped = new Map<string, PatientReportRow[]>();
  for (const r of rows) {
    const key = r.doctorName || "Unassigned";
    const list = grouped.get(key) ?? [];
    list.push(r);
    grouped.set(key, list);
  }

  const lines: string[] = [
    `BT /F2 15 Tf 36 756 Td (${escapePdfText(title)}) Tj ET`,
    `BT /F1 9 Tf 36 740 Td (${escapePdfText(subtitle)}) Tj ET`,
  ];

  let y = 716;
  for (const [doctorName, docRows] of grouped.entries()) {
    if (y < 60) break;
    lines.push(
      `BT /F2 10.5 Tf 36 ${y} Td (${escapePdfText(`${doctorName} (${docRows.length} patients)`)}) Tj ET`
    );
    y -= 14;
    lines.push(
      `BT /F2 8 Tf 36 ${y} Td (Token    Patient         Cabin    Date       Wait  Status     Doctor Note) Tj ET`
    );
    y -= 13;
    for (const row of docRows) {
      if (y < 42) break;
      const noteSnippet = (row.note || "-").replace(/\s+/g, " ").slice(0, 26);
      const line = `${row.token.padEnd(8)} ${row.patientName.slice(0, 14).padEnd(15)} ${row.cabin.slice(0, 7).padEnd(8)} ${row.dateIso} ${String(row.waitMin).padStart(2)}m   ${row.status.padEnd(10)} ${noteSnippet}`;
      lines.push(`BT /F1 7.5 Tf 36 ${y} Td (${escapePdfText(line)}) Tj ET`);
      y -= 13;
    }
    y -= 10;
  }

  const streamContent = lines.join("\n");
  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n",
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
    `6 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const blob = new Blob([pdf], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}
