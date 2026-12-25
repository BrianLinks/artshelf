import { describe, expect, it } from "vitest";
import {
  colorParam,
  distinctSwatches,
  humanizeSlug,
  formatCents,
  formatDate,
  humanize,
  isHexColor,
  mediaKind,
  mediaLabel,
  tileHue,
  normalizeColor,
  parseDollarsToCents,
  starParts,
  toColorInputValue,
} from "../src/lib/format.js";

describe("formatCents", () => {
  it.each([
    [0, "$0.00"],
    [5, "$0.05"],
    [50_000, "$500.00"],
    [123_456_789, "$1,234,567.89"],
    [-1_250, "-$12.50"],
    [99, "$0.99"],
  ])("formats %d as %s", (cents, expected) => {
    expect(formatCents(cents)).toBe(expected);
  });
});

describe("parseDollarsToCents", () => {
  it.each([
    ["12", 1_200],
    ["12.5", 1_250],
    ["12.05", 1_205],
    ["$1,200.05", 120_005],
    ["  7 ", 700],
    ["0.99", 99],
  ])("parses %j as %d", (input, expected) => {
    expect(parseDollarsToCents(input)).toBe(expected);
  });

  it.each(["", "abc", "-5", "1.234", "1,00", "$", ".5", "1e3", "12.", "1,2345"])("rejects %j", (input) => {
    expect(parseDollarsToCents(input)).toBeNull();
  });
});

describe("formatDate", () => {
  it("formats in UTC", () => {
    expect(formatDate("2026-10-21T23:59:59.000Z")).toBe("21 Oct 2026");
    expect(formatDate("2026-01-01T00:00:00.000Z")).toBe("1 Jan 2026");
  });
  it("returns an empty string for nonsense", () => {
    expect(formatDate("not a date")).toBe("");
  });
});

describe("starParts", () => {
  it.each([
    [null, { full: 0, half: false, empty: 5 }],
    [5, { full: 5, half: false, empty: 0 }],
    [4.5, { full: 4, half: true, empty: 0 }],
    [4.3, { full: 4, half: true, empty: 0 }], // nearest half star
    [4.2, { full: 4, half: false, empty: 1 }],
    [3.8, { full: 4, half: false, empty: 1 }],
    [3.7, { full: 3, half: true, empty: 1 }],
    [1, { full: 1, half: false, empty: 4 }],
    [0, { full: 0, half: false, empty: 5 }],
  ])("splits %s into stars", (average, expected) => {
    expect(starParts(average)).toEqual(expected);
  });

  it("always adds up to five", () => {
    for (let tenths = 0; tenths <= 50; tenths++) {
      const { full, half, empty } = starParts(tenths / 10);
      expect(full + (half ? 1 : 0) + empty).toBe(5);
    }
  });
});

describe("small helpers", () => {
  it("humanizes codes", () => {
    expect(humanize("non_commercial")).toBe("Non commercial");
    expect(humanize("resale_as_is")).toBe("Resale as is");
    expect(humanize("")).toBe("");
  });

  it("handles colors", () => {
    expect(colorParam("#DC1414")).toBe("dc1414");
    expect(isHexColor("#f00")).toBe(true);
    expect(isHexColor("red")).toBe(false);
    expect(normalizeColor("#DC1414")).toBe("dc1414");
    expect(normalizeColor("nope")).toBe("");
  });
});

describe("toColorInputValue", () => {
  it("expands short hex and adds the #", () => {
    expect(toColorInputValue("f00")).toBe("#ff0000");
    expect(toColorInputValue("DC1414")).toBe("#dc1414");
    expect(toColorInputValue("#0A0")).toBe("#00aa00");
  });
  it("falls back for empty or invalid input", () => {
    expect(toColorInputValue("")).toBe("#dc1414");
    expect(toColorInputValue("red")).toBe("#dc1414");
  });
});

describe("humanizeSlug", () => {
  it("turns slugs into readable names", () => {
    expect(humanizeSlug("character-illustration")).toBe("Character illustration");
    expect(humanizeSlug("virtual-3d")).toBe("Virtual 3d");
    expect(humanizeSlug("illustration")).toBe("Illustration");
    expect(humanizeSlug("non_commercial")).toBe("Non commercial");
    expect(humanizeSlug("")).toBe("");
  });
});

describe("distinctSwatches", () => {
  const teals = ["#127a6a", "#14a090", "#0f8070", "#14917f", "#10786a"].map((hex, index) => ({ hex, weightBps: 2000 - index }));

  it("collapses near-identical colors", () => {
    const shown = distinctSwatches(teals);
    expect(shown.length).toBeGreaterThanOrEqual(1);
    expect(shown.length).toBeLessThan(teals.length);
    expect(shown[0]).toEqual(teals[0]);
  });

  it("keeps clearly different colors, in order, up to five", () => {
    const palette = ["#dc1414", "#1428dc", "#14c828", "#f0c814", "#a020f0", "#101010", "#f0f0f0"].map((hex) => ({ hex, weightBps: 1 }));
    expect(distinctSwatches(palette).map((entry) => entry.hex)).toEqual(["#dc1414", "#1428dc", "#14c828", "#f0c814", "#a020f0"]);
    expect(distinctSwatches(palette, 48, 3)).toHaveLength(3);
  });

  it("copes with empty and invalid input", () => {
    expect(distinctSwatches([])).toEqual([]);
    expect(distinctSwatches([{ hex: "nope" }, { hex: "#ffffff" }]).map((entry) => entry.hex)).toEqual(["#ffffff"]);
  });

  it("keeps extra fields on the swatches", () => {
    expect(distinctSwatches([{ hex: "#000000", weightBps: 9 }])[0]?.weightBps).toBe(9);
  });
});

describe("mediaLabel", () => {
  it.each([
    ["audio/wav", "\u266a Audio file"],
    ["audio/mpeg", "\u266a Audio file"],
    ["video/mp4", "\u25b6 Video file"],
    ["application/zip", "Archive"],
    ["application/pdf", "PDF document"],
    ["image/png", "Image"],
    ["application/x-unknown", "application/x-unknown"],
  ])("labels %s", (mime, label) => {
    expect(mediaLabel(mime)).toBe(label);
  });
});

describe("mediaKind", () => {
  it.each([
    ["image/png", "image"],
    ["image/webp", "image"],
    ["audio/wav", "audio"],
    ["audio/mpeg", "audio"],
    ["video/mp4", "video"],
    ["application/zip", "archive"],
    ["application/pdf", "document"],
    ["application/x-unknown", "file"],
    ["", "file"],
  ])("classifies %j as %s", (mime, kind) => {
    expect(mediaKind(mime)).toBe(kind);
  });
});

describe("tileHue", () => {
  it("is stable and within the color wheel", () => {
    expect(tileHue("Rainy Window Loop")).toBe(tileHue("Rainy Window Loop"));
    for (const text of ["", "a", "Title Card Animation (demo file)", "日本語", "x".repeat(500)]) {
      const hue = tileHue(text);
      expect(Number.isInteger(hue)).toBe(true);
      expect(hue).toBeGreaterThanOrEqual(0);
      expect(hue).toBeLessThan(360);
    }
  });

  it("gives different titles different colors", () => {
    const hues = new Set(["Rainy Window Loop", "Title Card Animation", "Kitsune Rig", "Moonlit Commute", "Monochrome Poster", "Pastel Pattern"].map(tileHue));
    expect(hues.size).toBeGreaterThanOrEqual(5);
  });
});
