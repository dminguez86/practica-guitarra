import { describe, expect, it } from "vitest";
import {
  analyzeStereoChannels,
  applyQuickPreset,
  processQuickSeparation,
} from "../quickSeparator";

function rms(arr: Float32Array, start = 2000): number {
  let sum = 0;
  const n = arr.length - start;
  for (let i = start; i < arr.length; i++) {
    sum += arr[i] * arr[i];
  }
  return Math.sqrt(sum / Math.max(1, n));
}

describe("Quick Mid/Side Vocal & Guitar Separator", () => {
  const sr = 44100;
  const len = 8820; // 0.2s

  it("preserves original stereo exactly when preset is 'all'", () => {
    const l = new Float32Array(len);
    const r = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      l[i] = 0.4 * Math.sin((2 * Math.PI * 1000 * i) / sr);
      r[i] = -0.3 * Math.sin((2 * Math.PI * 1400 * i) / sr);
    }
    const out = processQuickSeparation(l, r, sr, applyQuickPreset("all"));
    expect(out.left[3000]).toBeCloseTo(l[3000], 6);
    expect(out.right[3000]).toBeCloseTo(r[3000], 6);
  });

  it("removes center 1 kHz vocal while preserving mono 70 Hz bass", () => {
    // 1. Center 1 kHz vocal only (L === R)
    const vocalL = new Float32Array(len);
    const vocalR = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const v = 0.5 * Math.sin((2 * Math.PI * 1000 * i) / sr);
      vocalL[i] = v;
      vocalR[i] = v;
    }
    const vocalRemoved = processQuickSeparation(
      vocalL,
      vocalR,
      sr,
      applyQuickPreset("no-vocals")
    );
    expect(rms(vocalRemoved.left)).toBeLessThan(rms(vocalL) * 0.12);

    // 2. Center 70 Hz bass only (L === R) -> should stay strong!
    const bassL = new Float32Array(len);
    const bassR = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const b = 0.5 * Math.sin((2 * Math.PI * 70 * i) / sr);
      bassL[i] = b;
      bassR[i] = b;
    }
    const bassKept = processQuickSeparation(
      bassL,
      bassR,
      sr,
      applyQuickPreset("no-vocals")
    );
    expect(rms(bassKept.left)).toBeGreaterThan(rms(bassL) * 0.85);
  });

  it("isolates center vocal and rejects stereo side signal on 'only-vocals'", () => {
    // Pure side signal (L = +s, R = -s)
    const sideL = new Float32Array(len);
    const sideR = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const s = 0.5 * Math.sin((2 * Math.PI * 1400 * i) / sr);
      sideL[i] = s;
      sideR[i] = -s;
    }
    const out = processQuickSeparation(
      sideL,
      sideR,
      sr,
      applyQuickPreset("only-vocals")
    );
    expect(rms(out.left)).toBeLessThan(rms(sideL) * 0.15);
  });

  it("attenuates stereo 1.4 kHz guitar on 'no-guitar' and isolates it on 'only-guitar'", () => {
    const sideL = new Float32Array(len);
    const sideR = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const s = 0.5 * Math.sin((2 * Math.PI * 1400 * i) / sr);
      sideL[i] = s;
      sideR[i] = -s;
    }
    const noGuitar = processQuickSeparation(
      sideL,
      sideR,
      sr,
      applyQuickPreset("no-guitar")
    );
    const onlyGuitar = processQuickSeparation(
      sideL,
      sideR,
      sr,
      applyQuickPreset("only-guitar")
    );
    expect(rms(noGuitar.left)).toBeLessThan(rms(sideL) * 0.25);
    expect(rms(onlyGuitar.left)).toBeGreaterThan(rms(sideL) * 0.9);
  });

  it("detects dual-mono audio (L === R) vs real stereo audio", () => {
    const a = new Float32Array(1000);
    const b = new Float32Array(1000);
    for (let i = 0; i < 1000; i++) {
      a[i] = Math.sin((2 * Math.PI * 440 * i) / sr);
      b[i] = Math.cos((2 * Math.PI * 660 * i) / sr);
    }
    expect(analyzeStereoChannels(a, a).isNearMono).toBe(true);
    expect(analyzeStereoChannels(a, b).isNearMono).toBe(false);
  });
});
