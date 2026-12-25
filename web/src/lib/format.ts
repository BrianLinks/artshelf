/** Display helpers. Pure functions with no DOM access, so they run under Node in tests. */

export function formatCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(cents));
  const dollars = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}$${dollars}.${String(abs % 100).padStart(2, "0")}`;
}

/** Parses what a person types into a dollar field ("12", "12.5", "$1,200.05") into whole cents, or null if invalid. */
export function parseDollarsToCents(input: string): number | null {
  const match = /^\$?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(input.trim());
  if (!match) return null;
  const whole = Number((match[1] as string).replace(/,/g, ""));
  const fraction = Number((match[2] ?? "").padEnd(2, "0"));
  const cents = whole * 100 + fraction;
  return Number.isSafeInteger(cents) ? cents : null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** "21 Oct 2026" in UTC, or an empty string for an invalid date. */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export interface StarParts {
  full: number;
  half: boolean;
  empty: number;
}

/** Splits an average rating into whole, half and empty stars (rounded to the nearest half). */
export function starParts(average: number | null): StarParts {
  if (average === null) return { full: 0, half: false, empty: 5 };
  const halves = Math.max(0, Math.min(10, Math.round(average * 2)));
  const full = Math.floor(halves / 2);
  const half = halves % 2 === 1;
  return { full, half, empty: 5 - full - (half ? 1 : 0) };
}

/** "non_commercial" becomes "Non commercial"; "resale_as_is" becomes "Resale as is". */
export function humanize(code: string): string {
  const text = code.replace(/_/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Strips a leading # so a hex color can go in a URL. */
export function colorParam(hex: string): string {
  return hex.replace(/^#/, "").toLowerCase();
}

export function isHexColor(value: string): boolean {
  return /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim());
}

/** Turns a color from the page's color input ("#rrggbb") into the API's form, or an empty string if it is not a color. */
export function normalizeColor(value: string): string {
  return isHexColor(value) ? colorParam(value.trim()) : "";
}

/** The value a <input type="color"> needs: "#rrggbb". Short or invalid input becomes a neutral default. */
export function toColorInputValue(hex: string): string {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return "#dc1414";
  let digits = (match[1] as string).toLowerCase();
  if (digits.length === 3) digits = [...digits].map((digit) => digit + digit).join("");
  return `#${digits}`;
}

/** "character-illustration" becomes "Character illustration". Works for hyphens and underscores. */
export function humanizeSlug(code: string): string {
  return humanize(code.replace(/[-_]+/g, " "));
}

function channels(hex: string): [number, number, number] | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const value = parseInt(match[1] as string, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/**
 * Drops swatches that look the same as one already kept, so five shades of teal show as one or two dots instead of
 * five near-identical circles. Keeps the order of the palette (most common first).
 */
export function distinctSwatches<T extends { hex: string }>(palette: readonly T[], minDistance = 48, max = 5): T[] {
  const kept: { color: T; rgb: [number, number, number] }[] = [];
  for (const color of palette) {
    const rgb = channels(color.hex);
    if (!rgb) continue;
    const similar = kept.some((other) => Math.hypot(rgb[0] - other.rgb[0], rgb[1] - other.rgb[1], rgb[2] - other.rgb[2]) < minDistance);
    if (!similar) kept.push({ color, rgb });
    if (kept.length === max) break;
  }
  return kept.map((entry) => entry.color);
}

/** A short, friendly name for a file type, shown where there is no picture to preview. */
export function mediaLabel(mime: string): string {
  if (mime.startsWith("audio/")) return "\u266a Audio file";
  if (mime.startsWith("video/")) return "\u25b6 Video file";
  if (mime === "application/zip") return "Archive";
  if (mime === "application/pdf") return "PDF document";
  if (mime.startsWith("image/")) return "Image";
  return mime;
}

export type MediaKind = "image" | "audio" | "video" | "archive" | "document" | "file";

/** What sort of file a MIME type is, so listings without a picture can show a matching illustration. */
export function mediaKind(mime: string): MediaKind {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("video/")) return "video";
  if (mime === "application/zip") return "archive";
  if (mime === "application/pdf") return "document";
  return "file";
}

/** A stable hue from 0 to 359 for a piece of text, so each untitled-picture tile keeps its own color. */
export function tileHue(text: string): number {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = (hash * 33 + text.charCodeAt(i)) >>> 0;
  return hash % 360;
}
