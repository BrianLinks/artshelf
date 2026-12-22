import { seededRandom } from "./art.js";

/**
 * A short synthesized melody as a real, playable 16-bit mono WAV file: ten notes from a minor pentatonic scale, each a
 * decaying sine with a soft overtone. Generated from the seed, so the same seed always gives the same file.
 */
export function generateWav(seed: number, seconds = 2.5, sampleRate = 8000): Buffer {
  if (!(seconds > 0 && seconds <= 30)) throw new RangeError("seconds must be between 0 and 30");
  const random = seededRandom(seed);
  const scale = [0, 3, 5, 7, 10];
  const notes = 10;
  const total = Math.floor(seconds * sampleRate);
  const perNote = Math.max(1, Math.floor(total / notes));
  const frequencies = Array.from({ length: notes }, () => 220 * 2 ** ((scale[Math.floor(random() * scale.length)] as number) / 12));

  const data = Buffer.alloc(total * 2);
  for (let i = 0; i < total; i++) {
    const note = Math.min(notes - 1, Math.floor(i / perNote));
    const position = i % perNote;
    const envelope = Math.exp((-4 * position) / perNote) * Math.min(1, position / 80);
    const frequency = frequencies[note] as number;
    const phase = (2 * Math.PI * frequency * i) / sampleRate;
    const sample = (Math.sin(phase) * 0.35 + Math.sin(phase * 2) * 0.1) * envelope;
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sample)) * 32767), i * 2);
  }

  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "latin1");
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVE", 8, "latin1");
  header.write("fmt ", 12, "latin1");
  header.writeUInt32LE(16, 16); // size of the format chunk
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28); // bytes per second
  header.writeUInt16LE(2, 32); // bytes per frame
  header.writeUInt16LE(16, 34); // bits per sample
  header.write("data", 36, "latin1");
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

function box(type: string, payload: Buffer): Buffer {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(8 + payload.length, 0);
  header.write(type, 4, "latin1");
  return Buffer.concat([header, payload]);
}

/**
 * A 32-byte MP4 container with the right file signature and no footage. There is no video encoder in this offline
 * project, so demo video listings use this clearly labelled placeholder; it passes the upload checks but does not play.
 */
export function placeholderMp4(): Buffer {
  const brands = Buffer.alloc(16);
  brands.write("isom", 0, "latin1"); // major brand
  brands.writeUInt32BE(0x200, 4); // minor version
  brands.write("isom", 8, "latin1");
  brands.write("iso2", 12, "latin1"); // compatible brands
  return Buffer.concat([box("ftyp", brands), box("mdat", Buffer.alloc(0))]);
}
