import type { AttemptResult } from "../../../shared/types.js";

export const CERTIFICATE_WIDTH = 1600;
export const CERTIFICATE_HEIGHT = 1131;
export const CERTIFICATE_FILENAME_PREFIX = "IQ-Arc-Certificate-";
export const CERTIFICATE_MAX_NAME_LENGTH = 48;

export interface CertificateInput {
  name: string;
  result: AttemptResult;
}

export type CertificateNameValidation = { ok: true; name: string } | { ok: false; error: string };

// eslint-disable-next-line no-control-regex -- control characters are deliberately rejected in names
const CONTROL_CHARACTER_PATTERN = /[\u0000-\u001f\u007f]/;
// eslint-disable-next-line no-control-regex -- control characters are deliberately rejected in filenames
const ILLEGAL_FILENAME_PATTERN = /[<>:"/\\|?*\u0000-\u001f\u007f]+/g;

const palette = {
  paper: "#f3efe5",
  surface: "#fffdf7",
  ink: "#17211f",
  inkSoft: "#52605b",
  lime: "#c9f06b",
  coral: "#ff6b4a",
  blue: "#3155e7",
  white: "#ffffff",
  muted: "#c5cec9",
  divider: "#3e4b47",
} as const;

const DISPLAY_FONT = '"Space Grotesk Variable", "Avenir Next", sans-serif';
const EDITORIAL_FONT = '"Instrument Serif", Georgia, serif';

/**
 * Trims outer whitespace and collapses internal runs of whitespace to a single space.
 */
export function normalizeCertificateName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function validateCertificateName(value: string): CertificateNameValidation {
  if (CONTROL_CHARACTER_PATTERN.test(value)) {
    return { ok: false, error: "Use one line of printable characters for the name." };
  }

  const name = normalizeCertificateName(value);
  if (!name) {
    return { ok: false, error: "Enter the name you want printed on the certificate." };
  }
  if (name.length > CERTIFICATE_MAX_NAME_LENGTH) {
    return {
      ok: false,
      error: `Keep the name to ${CERTIFICATE_MAX_NAME_LENGTH} characters or fewer.`,
    };
  }

  return { ok: true, name };
}

export function buildCertificateFilename(name: string): string {
  const cleaned = normalizeCertificateName(name)
    .replace(ILLEGAL_FILENAME_PATTERN, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, CERTIFICATE_MAX_NAME_LENGTH)
    .replace(/^[-.]+|[-.]+$/g, "");
  const safeName = cleaned.length > 0 ? cleaned : "Candidate";
  return `${CERTIFICATE_FILENAME_PREFIX}${safeName}.png`;
}

export function formatCertificateDate(completedAt: string): string {
  const date = new Date(completedAt);
  if (Number.isNaN(date.getTime())) {
    return completedAt;
  }

  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function drawCertificate(
  context: CanvasRenderingContext2D,
  input: { name: string; result: AttemptResult },
): void {
  const { name, result } = input;
  const width = CERTIFICATE_WIDTH;
  const height = CERTIFICATE_HEIGHT;

  context.fillStyle = palette.paper;
  context.fillRect(0, 0, width, height);

  // Subtle oversized arc motif behind the content.
  context.beginPath();
  context.arc(width - 360, 650, 410, Math.PI * 0.45, Math.PI * 1.2);
  context.strokeStyle = "rgba(23, 33, 31, 0.06)";
  context.lineWidth = 76;
  context.stroke();

  // Top accent bands and bottom ink rule.
  context.fillStyle = palette.lime;
  context.fillRect(0, 0, width, 28);
  context.fillStyle = palette.blue;
  context.fillRect(0, 28, 250, 10);
  context.fillStyle = palette.coral;
  context.fillRect(250, 28, 150, 10);
  context.fillStyle = palette.ink;
  context.fillRect(0, height - 18, width, 18);

  // Inner frame.
  context.strokeStyle = palette.ink;
  context.lineWidth = 3;
  context.strokeRect(54, 76, width - 108, height - 172);

  // Brand lockup.
  context.fillStyle = palette.ink;
  context.fillRect(112, 120, 72, 72);
  context.fillStyle = palette.lime;
  context.font = `700 26px ${DISPLAY_FONT}`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText("IQ", 148, 157);
  context.fillStyle = palette.ink;
  context.textAlign = "left";
  context.font = `700 40px ${DISPLAY_FONT}`;
  context.fillText("Arc", 200, 157);

  context.fillStyle = palette.inkSoft;
  context.textAlign = "right";
  context.font = `700 17px ${DISPLAY_FONT}`;
  context.fillText("REASONING ASSESSMENT", width - 112, 157);

  // Title block.
  context.textAlign = "center";
  context.fillStyle = palette.blue;
  context.font = `700 19px ${DISPLAY_FONT}`;
  context.fillText("CERTIFICATE OF COMPLETION", width / 2, 276);
  context.fillStyle = palette.ink;
  context.font = `400 108px ${EDITORIAL_FONT}`;
  context.fillText("Certificate of Completion", width / 2, 372);

  context.fillStyle = palette.inkSoft;
  context.font = `600 24px ${DISPLAY_FONT}`;
  context.fillText("This certifies that", width / 2, 440);

  // Recipient name, shrunk until it fits the available width.
  const nameSize = fitFontSize(context, name, 1280, 108, 40, `700`, DISPLAY_FONT);
  context.fillStyle = palette.ink;
  context.font = `700 ${nameSize}px ${DISPLAY_FONT}`;
  context.fillText(name, width / 2, 570);

  // Accent underline under the name.
  context.fillStyle = palette.lime;
  context.fillRect(width / 2 - 90, 612, 180, 10);
  context.fillStyle = palette.ink;
  context.fillRect(width / 2 - 170, 640, 340, 2);

  const questionWord = result.total === 1 ? "question" : "questions";
  context.fillStyle = palette.inkSoft;
  context.font = `500 25px ${DISPLAY_FONT}`;
  context.fillText(
    `completed all ${result.total} ${questionWord} of the IQ Arc reasoning test.`,
    width / 2,
    688,
  );

  // Score strip.
  const stripX = 112;
  const stripY = 736;
  const stripWidth = width - 224;
  const stripHeight = 170;
  context.fillStyle = palette.ink;
  context.fillRect(stripX, stripY, stripWidth, stripHeight);

  const columnWidth = stripWidth / 3;
  context.strokeStyle = palette.divider;
  context.lineWidth = 1.5;
  for (let index = 1; index < 3; index += 1) {
    const x = stripX + columnWidth * index;
    context.beginPath();
    context.moveTo(x, stripY + 28);
    context.lineTo(x, stripY + stripHeight - 28);
    context.stroke();
  }

  drawMetric(
    context,
    stripX + columnWidth * 0.5,
    stripY,
    "ESTIMATED IQ",
    String(result.estimatedIq),
    `95% range ${result.iqRange.low}\u2013${result.iqRange.high}`,
  );
  drawMetric(
    context,
    stripX + columnWidth * 1.5,
    stripY,
    "ACCURACY SCORE",
    `${result.score} / 100`,
    `${result.correctCount} of ${result.total} correct`,
  );
  drawMetric(
    context,
    stripX + columnWidth * 2.5,
    stripY,
    "PERCENTILE",
    `${result.percentile}th`,
    "educational estimate",
  );

  // Footer metadata.
  context.fillStyle = palette.inkSoft;
  context.textAlign = "left";
  context.font = `500 18px ${DISPLAY_FONT}`;
  context.fillText(`Completed ${formatCertificateDate(result.completedAt)}`, 112, 1002);
  context.textAlign = "right";
  context.fillText(`Attempt ${result.attemptId.slice(0, 8)}`, width - 112, 1002);
  context.textAlign = "center";
  context.font = `500 17px ${DISPLAY_FONT}`;
  context.fillText(
    "IQ Arc \u00b7 Educational estimate \u00b7 Not a clinical assessment",
    width / 2,
    1042,
  );
}

function drawMetric(
  context: CanvasRenderingContext2D,
  centerX: number,
  top: number,
  label: string,
  value: string,
  caption: string,
): void {
  context.textAlign = "center";
  context.fillStyle = palette.lime;
  context.font = `700 15px ${DISPLAY_FONT}`;
  context.fillText(label, centerX, top + 34);
  context.fillStyle = palette.white;
  context.font = `700 52px ${DISPLAY_FONT}`;
  context.fillText(value, centerX, top + 94);
  context.fillStyle = palette.muted;
  context.font = `500 17px ${DISPLAY_FONT}`;
  context.fillText(caption, centerX, top + 136);
}

function fitFontSize(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  weight: string,
  family: string,
): number {
  for (let size = startSize; size > minSize; size -= 2) {
    context.font = `${weight} ${size}px ${family}`;
    if (context.measureText(text).width <= maxWidth) {
      return size;
    }
  }
  return minSize;
}

async function waitForDocumentFonts(): Promise<void> {
  const fonts = typeof document === "undefined" ? undefined : document.fonts;
  if (!fonts) {
    return;
  }

  await Promise.all([
    fonts.load(`700 32px ${DISPLAY_FONT}`).catch(() => []),
    fonts.load(`400 108px ${EDITORIAL_FONT}`).catch(() => []),
  ]);
  await fonts.ready;
}

export async function renderCertificatePng(input: CertificateInput): Promise<Blob> {
  const validation = validateCertificateName(input.name);
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  await waitForDocumentFonts();

  const canvas = document.createElement("canvas");
  canvas.width = CERTIFICATE_WIDTH;
  canvas.height = CERTIFICATE_HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Certificate rendering is not supported in this browser.");
  }

  drawCertificate(context, { name: validation.name, result: input.result });

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("The certificate image could not be created."));
      }
    }, "image/png");
  });
}

export async function downloadCertificate(input: CertificateInput): Promise<string> {
  const validation = validateCertificateName(input.name);
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  const blob = await renderCertificatePng({ name: validation.name, result: input.result });
  const filename = buildCertificateFilename(validation.name);
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.rel = "noopener";
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
  return filename;
}
