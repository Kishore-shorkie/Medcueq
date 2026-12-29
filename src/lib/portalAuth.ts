import { getInternetClientNow } from "@/lib/dateUtils";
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
  avatarUrl?: string | null;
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
const DOCTOR_AVATARS_KEY = "medcueq_doctor_avatars_v1";
const ADMIN_SESSION_KEY = "medcueq_admin_session_v1";
const DOCTOR_SESSION_KEY = "medcueq_doctor_session_v1";

export function loadDoctorAvatars(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(DOCTOR_AVATARS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveDoctorAvatar(doctorId: string, doctorName: string, dataUrl: string) {
  if (typeof window === "undefined") return;
  try {
    const current = loadDoctorAvatars();
    if (doctorId) current[doctorId] = dataUrl;
    const normName = doctorName.trim().toLowerCase();
    if (normName) current[`name:${normName}`] = dataUrl;
    window.localStorage.setItem(DOCTOR_AVATARS_KEY, JSON.stringify(current));
    window.dispatchEvent(new CustomEvent("medcueq:doctor-avatars", { detail: current }));
  } catch {
    // ignore storage quota errors
  }
}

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

async function loadLogoJpegBytes(): Promise<{
  bytes: Uint8Array;
  width: number;
  height: number;
} | null> {
  if (typeof window === "undefined") return null;
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Logo load failed"));
      img.src = "/images/medcueq-logo.png";
    });
    const targetH = 96;
    const targetW = Math.max(
      120,
      Math.round((img.naturalWidth / Math.max(1, img.naturalHeight)) * targetH)
    );
    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#EEF6FF";
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    const base64 = dataUrl.split(",")[1];
    if (!base64) return null;
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { bytes, width: targetW, height: targetH };
  } catch {
    return null;
  }
}

export async function generateBrandedPdfBlob(
  title: string,
  subtitle: string,
  rows: PatientReportRow[]
): Promise<Blob> {
  const escapePdfText = (input: string) =>
    input
      .replace(/[^\x20-\x7E]/g, "-")
      .replaceAll("\\", "\\\\")
      .replaceAll("(", "\\(")
      .replaceAll(")", "\\)");

  const logo = await loadLogoJpegBytes();

  const grouped = new Map<string, PatientReportRow[]>();
  for (const r of rows) {
    const key = r.doctorName || "Unassigned";
    const list = grouped.get(key) ?? [];
    list.push(r);
    grouped.set(key, list);
  }

  const totalCount = rows.length;
  const completedCount = rows.filter((r) => r.status === "Completed").length;
  const avgWait =
    totalCount > 0
      ? Math.round(rows.reduce((sum, r) => sum + (r.waitMin || 0), 0) / totalCount)
      : 0;
  const generatedLabel = getInternetClientNow().toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const pages: string[][] = [[]];
  let pageIdx = 0;

  const drawHeader = (cmds: string[], isFirstPage: boolean) => {
    // Top Azure Blue accent bar (#0E74E8)
    cmds.push("0.055 0.455 0.910 rg 0 784 612 8 re f");
    // Soft Ice-Blue header background (#EEF6FF)
    cmds.push("0.933 0.965 1.000 rg 0 706 612 78 re f");
    // Bottom hairline
    cmds.push("0.820 0.890 0.969 RG 0.75 w 0 706 m 612 706 l S");

    if (logo) {
      const drawH = 38;
      const drawW = Number(((logo.width / logo.height) * drawH).toFixed(2));
      cmds.push(`q ${drawW} 0 0 ${drawH} 34 726 cm /Im1 Do Q`);
    } else {
      cmds.push("0.055 0.455 0.910 rg 34 732 28 28 re f");
      cmds.push("1 1 1 rg BT /F2 12 Tf 40 742 Td (MQ) Tj ET");
      cmds.push("0.090 0.212 0.365 rg BT /F2 14 Tf 68 742 Td (MedcueQ) Tj ET");
    }

    const titleX = logo ? 176 : 140;
    cmds.push(
      `0.090 0.212 0.365 rg BT /F2 14 Tf ${titleX} 752 Td (${escapePdfText(title.slice(0, 56))}) Tj ET`
    );
    cmds.push(
      `0.278 0.392 0.522 rg BT /F1 8.5 Tf ${titleX} 736 Td (${escapePdfText(subtitle.slice(0, 74))}) Tj ET`
    );
    cmds.push(
      `0.420 0.510 0.600 rg BT /F1 7.5 Tf ${titleX} 722 Td (${escapePdfText(`Generated: ${generatedLabel}`)}) Tj ET`
    );

    if (isFirstPage) {
      const kpis = [
        { label: "TOTAL PATIENTS", value: String(totalCount), bg: "0.957 0.976 1.000", accent: "0.055 0.455 0.910" },
        { label: "COMPLETED VISITS", value: String(completedCount), bg: "0.910 0.973 0.957", accent: "0.075 0.643 0.482" },
        { label: "AVERAGE WAIT", value: `${avgWait} min`, bg: "0.957 0.976 1.000", accent: "0.090 0.212 0.365" },
      ];
      kpis.forEach((k, i) => {
        const x = 34 + i * 184;
        cmds.push(`${k.bg} rg ${x} 650 174 44 re f`);
        cmds.push(`0.863 0.918 0.969 RG 0.75 w ${x} 650 174 44 re S`);
        cmds.push(`${k.accent} rg ${x} 650 3.5 44 re f`);
        cmds.push(`0.357 0.455 0.576 rg BT /F2 7.5 Tf ${x + 12} 679 Td (${k.label}) Tj ET`);
        cmds.push(`0.090 0.212 0.365 rg BT /F2 15 Tf ${x + 12} 660 Td (${escapePdfText(k.value)}) Tj ET`);
      });
    }
  };

  drawHeader(pages[0], true);
  let y = 626;

  const ensureSpace = (needed: number) => {
    if (y - needed < 48) {
      pageIdx += 1;
      pages.push([]);
      drawHeader(pages[pageIdx], false);
      y = 684;
    }
  };

  const drawTableHeader = (cmds: string[], topY: number) => {
    const ty = topY - 12;
    cmds.push(`0.055 0.455 0.910 rg 34 ${topY - 18} 544 18 re f`);
    cmds.push(
      `1 1 1 rg BT /F2 8 Tf 1 0 0 1 40 ${ty} Tm (Token) Tj 1 0 0 1 84 ${ty} Tm (Patient) Tj 1 0 0 1 166 ${ty} Tm (Cabin) Tj 1 0 0 1 214 ${ty} Tm (Reason) Tj 1 0 0 1 286 ${ty} Tm (Date) Tj 1 0 0 1 344 ${ty} Tm (Time) Tj 1 0 0 1 394 ${ty} Tm (Wait) Tj 1 0 0 1 426 ${ty} Tm (Status) Tj 1 0 0 1 478 ${ty} Tm (Doctor Note) Tj ET`
    );
  };

  for (const [doctorName, docRows] of grouped.entries()) {
    ensureSpace(58);
    pages[pageIdx].push(`0.910 0.973 0.957 rg 34 ${y - 20} 544 20 re f`);
    pages[pageIdx].push(`0.075 0.643 0.482 rg 34 ${y - 20} 4 20 re f`);
    pages[pageIdx].push(
      `0.090 0.212 0.365 rg BT /F2 10 Tf 1 0 0 1 46 ${y - 13} Tm (${escapePdfText(`${doctorName}  (${docRows.length} patients)`)}) Tj ET`
    );
    y -= 24;

    drawTableHeader(pages[pageIdx], y);
    y -= 18;

    docRows.forEach((row, rIdx) => {
      ensureSpace(22);
      if (y === 684) {
        drawTableHeader(pages[pageIdx], y);
        y -= 18;
      }
      if (rIdx % 2 === 1) {
        pages[pageIdx].push(`0.973 0.984 0.996 rg 34 ${y - 17} 544 17 re f`);
      } else {
        pages[pageIdx].push(`1 1 1 rg 34 ${y - 17} 544 17 re f`);
      }
      pages[pageIdx].push(`0.886 0.933 0.976 RG 0.5 w 34 ${y - 17} m 578 ${y - 17} l S`);

      const reasonSnippet = (row.reason || "-").replace(/\s+/g, " ").slice(0, 12);
      const noteSnippet = (row.note || "-").replace(/\s+/g, " ").slice(0, 17);
      const timeSnippet = (row.completedAt || "-").replace(/\s+/g, " ").slice(0, 10);
      const textY = y - 12;
      pages[pageIdx].push(
        `0.055 0.455 0.910 rg BT /F2 8 Tf 1 0 0 1 40 ${textY} Tm (${escapePdfText(row.token)}) Tj ET`
      );
      pages[pageIdx].push(
        `0.090 0.212 0.365 rg BT /F1 8 Tf 1 0 0 1 84 ${textY} Tm (${escapePdfText(row.patientName.slice(0, 13))}) Tj 1 0 0 1 166 ${textY} Tm (${escapePdfText(row.cabin.slice(0, 9))}) Tj 1 0 0 1 214 ${textY} Tm (${escapePdfText(reasonSnippet)}) Tj 1 0 0 1 286 ${textY} Tm (${escapePdfText(row.dateIso)}) Tj 1 0 0 1 344 ${textY} Tm (${escapePdfText(timeSnippet)}) Tj 1 0 0 1 394 ${textY} Tm (${escapePdfText(`${row.waitMin}m`)}) Tj 1 0 0 1 426 ${textY} Tm (${escapePdfText(row.status)}) Tj 1 0 0 1 478 ${textY} Tm (${escapePdfText(noteSnippet)}) Tj ET`
      );
      y -= 17;
    });
    y -= 14;
  }

  const totalPages = pages.length;
  pages.forEach((cmds, idx) => {
    cmds.push("0.863 0.918 0.969 RG 0.5 w 34 34 m 578 34 l S");
    cmds.push(
      `0.420 0.510 0.600 rg BT /F1 7.5 Tf 1 0 0 1 34 22 Tm (MedcueQ - Smart Clinic Queue & Token Management) Tj 1 0 0 1 524 22 Tm (Page ${idx + 1} of ${totalPages}) Tj ET`
    );
  });

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let byteLength = 0;
  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    byteLength += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    byteLength += b.length;
  };

  pushStr("%PDF-1.4\n");
  const offsets: number[] = [0];

  const fontRegularObj = 3;
  const fontBoldObj = 4;
  const logoObj = logo ? 5 : null;
  const firstPageObj = logo ? 6 : 5;
  const pageObjNums: number[] = [];
  for (let i = 0; i < totalPages; i++) {
    pageObjNums.push(firstPageObj + i * 2);
  }

  offsets.push(byteLength);
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  offsets.push(byteLength);
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(" ")}] /Count ${totalPages} >>\nendobj\n`
  );

  offsets.push(byteLength);
  pushStr("3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n");

  offsets.push(byteLength);
  pushStr("4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n");

  if (logo && logoObj) {
    offsets.push(byteLength);
    pushStr(
      `${logoObj} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logo.bytes.length} >>\nstream\n`
    );
    pushBytes(logo.bytes);
    pushStr("\nendstream\nendobj\n");
  }

  const xObjRef = logoObj ? ` /XObject << /Im1 ${logoObj} 0 R >>` : "";
  pages.forEach((cmds, i) => {
    const pObj = firstPageObj + i * 2;
    const cObj = pObj + 1;
    const streamStr = cmds.join("\n");
    offsets.push(byteLength);
    pushStr(
      `${pObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontRegularObj} 0 R /F2 ${fontBoldObj} 0 R >>${xObjRef} >> /Contents ${cObj} 0 R >>\nendobj\n`
    );
    offsets.push(byteLength);
    pushStr(`${cObj} 0 obj\n<< /Length ${streamStr.length} >>\nstream\n${streamStr}\nendstream\nendobj\n`);
  });

  const xrefOffset = byteLength;
  const totalObjs = offsets.length;
  pushStr(`xref\n0 ${totalObjs}\n`);
  pushStr("0000000000 65535 f \n");
  for (let i = 1; i < totalObjs; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  const merged = new Uint8Array(byteLength);
  let pos = 0;
  for (const c of chunks) {
    merged.set(c, pos);
    pos += c.length;
  }

  return new Blob([merged], { type: "application/pdf" });
}

/**
 * Generates and downloads a branded MedcueQ PDF 1.4 report.
 */
export async function downloadPdfReport(
  filename: string,
  title: string,
  subtitle: string,
  rows: PatientReportRow[]
) {
  const blob = await generateBrandedPdfBlob(title, subtitle, rows);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}
