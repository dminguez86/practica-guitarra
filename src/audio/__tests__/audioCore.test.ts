import { describe, expect, it } from "vitest";
import {
  buildExportFilename,
  computeBalanceGains,
  computeNextProgressiveSpeed,
  computePitchRatio,
  formatTime,
} from "../math";
import { synthesizeDemoGuitarRiffData } from "../demoRiff";
import { processSoundTouchOffline } from "../soundtouchOffline";
import { encodeStereoWav } from "../wavEncoder";

describe("Audio math helpers", () => {
  it("calculates pitch ratio accurately for semitones and cents", () => {
    expect(computePitchRatio(0, 0)).toBeCloseTo(1, 6);
    expect(computePitchRatio(12, 0)).toBeCloseTo(2, 6);
    expect(computePitchRatio(-12, 0)).toBeCloseTo(0.5, 6);
    // 432 Hz relative to 440 Hz is ~ -31.77 cents -> ratio ~ 0.9818
    expect(computePitchRatio(0, -32)).toBeCloseTo(0.98169, 4);
  });

  it("calculates true dual-channel stereo L/R balance gains", () => {
    expect(computeBalanceGains(0)).toEqual({ left: 1, right: 1 });
    expect(computeBalanceGains(-1)).toEqual({ left: 1, right: 0 });
    expect(computeBalanceGains(1)).toEqual({ left: 0, right: 1 });
    expect(computeBalanceGains(-0.5)).toEqual({ left: 1, right: 0.5 });
  });

  it("computes progressive speed-up cleanly up to target", () => {
    expect(computeNextProgressiveSpeed(75, 5, 100)).toBe(80);
    expect(computeNextProgressiveSpeed(98, 5, 100)).toBe(100);
    expect(computeNextProgressiveSpeed(100, 5, 100)).toBe(100);
  });

  it("formats time and descriptive WAV export filenames", () => {
    expect(formatTime(65.4, true)).toBe("1:05.4");
    expect(buildExportFilename("Mi Solo Épico.mp3", 80, -1, 0, false)).toBe(
      "mi_solo_epico_80pct_-1st.wav"
    );
    expect(buildExportFilename("riff.wav", 75, 0, -32, true)).toBe(
      "riff_75pct_-32c_bucle.wav"
    );
  });
});

describe("Demo guitar riff synthesis", () => {
  it("synthesizes a 9.6s stereo guitar riff with finite non-zero samples", () => {
    const riff = synthesizeDemoGuitarRiffData(44100);
    expect(riff.duration).toBeCloseTo(9.6, 1);
    expect(riff.left.length).toBe(riff.right.length);

    let peakL = 0;
    let peakR = 0;
    for (let i = 0; i < riff.left.length; i += 100) {
      expect(Number.isFinite(riff.left[i])).toBe(true);
      expect(Number.isFinite(riff.right[i])).toBe(true);
      peakL = Math.max(peakL, Math.abs(riff.left[i]));
      peakR = Math.max(peakR, Math.abs(riff.right[i]));
    }
    expect(peakL).toBeGreaterThan(0.2);
    expect(peakR).toBeGreaterThan(0.2);
  });
});

describe("SoundTouch offline time-stretch & pitch-shift", () => {
  it("stretches 1s audio to ~2s at 50% speed with pitch shift and no NaNs", async () => {
    const sr = 44100;
    const left = new Float32Array(sr);
    const right = new Float32Array(sr);
    for (let i = 0; i < sr; i++) {
      const s = 0.5 * Math.sin((2 * Math.PI * 440 * i) / sr);
      left[i] = s;
      right[i] = s * 0.8;
    }

    const res = await processSoundTouchOffline(left, right, 0, sr, 50, -2, -32);
    // At 50% speed, output length should be roughly 2x input (~88200 frames, allow SoundTouch window tolerance)
    expect(res.numFrames).toBeGreaterThan(sr * 1.7);
    expect(res.numFrames).toBeLessThan(sr * 2.3);

    let peak = 0;
    for (let i = 0; i < res.numFrames; i += 25) {
      expect(Number.isFinite(res.left[i])).toBe(true);
      expect(Number.isFinite(res.right[i])).toBe(true);
      peak = Math.max(peak, Math.abs(res.left[i]));
    }
    expect(peak).toBeGreaterThan(0.1);
  });
});

describe("16-bit Stereo WAV Encoder", () => {
  it("produces a valid RIFF/WAVE header and exact PCM byte size", () => {
    const sr = 44100;
    const frames = 1000;
    const l = new Float32Array(frames).fill(0.5);
    const r = new Float32Array(frames).fill(-0.5);

    const buf = encodeStereoWav(l, r, sr);
    expect(buf.byteLength).toBe(44 + frames * 4);

    const view = new DataView(buf);
    const ascii = (start: number, len: number) =>
      String.fromCharCode(...new Uint8Array(buf, start, len));

    expect(ascii(0, 4)).toBe("RIFF");
    expect(ascii(8, 4)).toBe("WAVE");
    expect(ascii(12, 4)).toBe("fmt ");
    expect(view.getUint16(22, true)).toBe(2); // stereo
    expect(view.getUint32(24, true)).toBe(sr);
    expect(view.getUint16(34, true)).toBe(16); // 16-bit
    expect(ascii(36, 4)).toBe("data");
    expect(view.getUint32(40, true)).toBe(frames * 4);
  });
});
