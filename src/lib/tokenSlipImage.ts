export interface TokenSlipImageInput {
  tokenNumber: string;
  doctorName: string;
  departmentName: string;
  cabin: string;
  etaLabel: string;
  issuedAtLabel?: string;
}

/**
 * Generates a crisp PNG token confirmation card (GPay-style) in the browser
 * with zero external dependencies, ready for native Share Sheet or download.
 */
export async function generateTokenSlipPng(
  input: TokenSlipImageInput
): Promise<Blob> {
  const width = 720;
  const height = 920;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not supported on this device.");

  // Soft mint-clinical background
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#eef6fb");
  bg.addColorStop(1, "#e6f6f2");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // White rounded card
  const x = 48;
  const y = 56;
  const w = width - 96;
  const h = height - 112;
  const r = 36;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();

  // Blue header bar inside card
  const grad = ctx.createLinearGradient(x, y, x + w, y + 250);
  grad.addColorStop(0, "#0b5fc7");
  grad.addColorStop(1, "#0e74e8");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + 240);
  ctx.lineTo(x, y + 240);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();

  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = "700 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("MEDCUEQ · TOKEN CONFIRMED", width / 2, y + 66);

  ctx.fillStyle = "#ffffff";
  ctx.font = "800 108px system-ui, -apple-system, sans-serif";
  ctx.fillText(input.tokenNumber, width / 2, y + 186);

  // Details
  ctx.fillStyle = "#17365d";
  ctx.font = "700 32px system-ui, -apple-system, sans-serif";
  ctx.fillText(input.doctorName, width / 2, y + 324);

  ctx.fillStyle = "#47627e";
  ctx.font = "600 24px system-ui, -apple-system, sans-serif";
  ctx.fillText(`${input.departmentName} · ${input.cabin}`, width / 2, y + 368);

  // Soft info pill
  ctx.fillStyle = "#eef6ff";
  ctx.fillRect(x + 64, y + 424, w - 128, 118);
  ctx.fillStyle = "#0e74e8";
  ctx.font = "700 20px system-ui, -apple-system, sans-serif";
  ctx.fillText("ESTIMATED WAIT", width / 2, y + 468);
  ctx.fillStyle = "#17365d";
  ctx.font = "800 38px system-ui, -apple-system, sans-serif";
  ctx.fillText(input.etaLabel, width / 2, y + 518);

  // Footer note
  ctx.fillStyle = "#47627e";
  ctx.font = "500 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("Please arrive near your cabin 10 mins", width / 2, y + 628);
  ctx.fillText("before your estimated call time.", width / 2, y + 660);

  const stamp =
    input.issuedAtLabel ||
    new Date().toLocaleString([], {
      day: "2-digit",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
  ctx.fillStyle = "#6b8299";
  ctx.font = "600 20px system-ui, -apple-system, sans-serif";
  ctx.fillText(`Issued ${stamp}`, width / 2, y + h - 48);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not generate token image."));
    }, "image/png");
  });
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
