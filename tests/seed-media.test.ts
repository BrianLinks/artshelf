import { describe, expect, it } from "vitest";
import { detectFormat } from "../src/assets/signatures.js";
import { generateComicSvg } from "../src/seed/art.js";
import { generateWav, placeholderMp4 } from "../src/seed/media.js";

describe("generateWav", () => {
  it("makes a real WAV file the upload checks recognise", () => {
    const wav = generateWav(1015);
    expect(detectFormat(wav)).toBe("wav");
    expect(wav.length).toBe(44 + 2 * 20_000); // 2.5 seconds, 8 kHz, 16-bit mono
  });

  it("has a consistent header", () => {
    const wav = generateWav(7);
    expect(wav.subarray(0, 4).toString()).toBe("RIFF");
    expect(wav.readUInt32LE(4)).toBe(wav.length - 8);
    expect(wav.subarray(36, 40).toString()).toBe("data");
    expect(wav.readUInt32LE(40)).toBe(wav.length - 44);
    expect(wav.readUInt32LE(24)).toBe(8000);
    expect(wav.readUInt16LE(22)).toBe(1);
    expect(wav.readUInt16LE(34)).toBe(16);
  });

  it("contains audible sound that never clips", () => {
    const wav = generateWav(1015);
    let peak = 0;
    for (let i = 44; i < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
    expect(peak).toBeGreaterThan(3_000);
    expect(peak).toBeLessThan(32_767);
  });

  it("is repeatable, and different for another seed", () => {
    expect(generateWav(1).equals(generateWav(1))).toBe(true);
    expect(generateWav(1).equals(generateWav(2))).toBe(false);
  });

  it("honours the length and rejects silly lengths", () => {
    expect(generateWav(1, 1).length).toBe(44 + 2 * 8_000);
    for (const bad of [0, -1, 31, NaN]) expect(() => generateWav(1, bad)).toThrow(RangeError);
  });
});

describe("placeholderMp4", () => {
  it("has the MP4 signature and nothing else", () => {
    const mp4 = placeholderMp4();
    expect(detectFormat(mp4)).toBe("mp4");
    expect(mp4.length).toBe(32);
    expect(mp4.readUInt32BE(0)).toBe(24);
    expect(mp4.subarray(4, 8).toString()).toBe("ftyp");
    expect(mp4.equals(placeholderMp4())).toBe(true);
  });
});

describe("generateComicSvg", () => {
  const colors: [string, string, string] = ["#1e1b4b", "#6d28d9", "#fcd34d"];

  it("draws three bordered panels and is repeatable", () => {
    const svg = generateComicSvg(1012, colors);
    expect(svg).toBe(generateComicSvg(1012, colors));
    expect(svg).not.toBe(generateComicSvg(1013, colors));
    expect(svg.match(/<clipPath/g)).toHaveLength(3);
    expect(svg.match(/stroke-width="6"/g)).toHaveLength(3);
    expect(svg.endsWith("</svg>")).toBe(true);
    expect(svg).not.toMatch(/NaN|undefined/);
  });

  it("rejects colors that are not #rrggbb", () => {
    for (const bad of ["red", "#fff", '#000000"/><script>', ""]) expect(() => generateComicSvg(1, [bad, "#000000", "#ffffff"])).toThrow(RangeError);
  });
});
