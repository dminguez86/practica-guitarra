import { describe, expect, it } from "vitest";
import {
  applyStemPreset,
  computeEffectiveStemGains,
  createInitialStemMixerState,
  makeOverlapWindow,
  remixStemsStereo,
  resampleStereoLinear,
  spliceRegionIntoStereo,
  type SeparatedStemsMap,
} from "../stemMixer";

function makeDummyStems(len: number): SeparatedStemsMap {
  return {
    drums: { left: new Float32Array(len).fill(0.1), right: new Float32Array(len).fill(0.1) },
    bass: { left: new Float32Array(len).fill(0.1), right: new Float32Array(len).fill(0.1) },
    other: { left: new Float32Array(len).fill(0.1), right: new Float32Array(len).fill(0.1) },
    vocals: { left: new Float32Array(len).fill(0.25), right: new Float32Array(len).fill(0.25) },
    guitar: { left: new Float32Array(len).fill(0.4), right: new Float32Array(len).fill(0.2) },
    piano: { left: new Float32Array(len).fill(0.05), right: new Float32Array(len).fill(0.05) },
  };
}

describe("Stem Mixer logic", () => {
  it("computes effective gains for all 5 quick presets", () => {
    const noGuitar = computeEffectiveStemGains(applyStemPreset("no-guitar"));
    expect(noGuitar.guitar).toBe(0);
    expect(noGuitar.vocals).toBe(1);
    expect(noGuitar.drums).toBe(1);

    const onlyGuitar = computeEffectiveStemGains(applyStemPreset("only-guitar"));
    expect(onlyGuitar.guitar).toBe(1);
    expect(onlyGuitar.vocals).toBe(0);
    expect(onlyGuitar.bass).toBe(0);

    const noVocals = computeEffectiveStemGains(applyStemPreset("no-vocals"));
    expect(noVocals.vocals).toBe(0);
    expect(noVocals.guitar).toBe(1);

    const onlyVocals = computeEffectiveStemGains(applyStemPreset("only-vocals"));
    expect(onlyVocals.vocals).toBe(1);
    expect(onlyVocals.guitar).toBe(0);
  });

  it("handles solo overriding non-solo tracks while respecting mute", () => {
    const st = createInitialStemMixerState();
    st.guitar.solo = true;
    st.vocals.solo = true;
    st.vocals.muted = true;
    const g = computeEffectiveStemGains(st);
    expect(g.guitar).toBe(1);
    expect(g.vocals).toBe(0);
    expect(g.drums).toBe(0);
  });

  it("remixes stems accurately for solo guitar and no-guitar", () => {
    const stems = makeDummyStems(64);
    const soloG = remixStemsStereo(stems, applyStemPreset("only-guitar"));
    expect(soloG.left[0]).toBeCloseTo(0.4, 5);
    expect(soloG.right[0]).toBeCloseTo(0.2, 5);

    const noG = remixStemsStereo(stems, applyStemPreset("no-guitar"));
    // 0.1 + 0.1 + 0.1 + 0.25 + 0.05 = 0.6
    expect(noG.left[0]).toBeCloseTo(0.6, 5);
  });

  it("resamples stereo audio cleanly between 48 kHz and 44.1 kHz", () => {
    const l = new Float32Array(4800).fill(0.5);
    const r = new Float32Array(4800).fill(-0.25);
    const out = resampleStereoLinear(l, r, 48000, 44100);
    expect(out.left.length).toBe(4410);
    expect(out.left[100]).toBeCloseTo(0.5, 4);
    expect(out.right[100]).toBeCloseTo(-0.25, 4);
  });

  it("splices a separated A-B loop back into full track without altering outside regions", () => {
    const origL = new Float32Array(2000).fill(0.2);
    const origR = new Float32Array(2000).fill(0.2);
    const regionL = new Float32Array(600).fill(0.8);
    const regionR = new Float32Array(600).fill(0.8);

    const spliced = spliceRegionIntoStereo(origL, origR, regionL, regionR, 500, 44100);
    expect(spliced.left[100]).toBeCloseTo(0.2, 5);
    expect(spliced.left[800]).toBeCloseTo(0.8, 5);
    expect(spliced.left[1500]).toBeCloseTo(0.2, 5);
  });

  it("builds a symmetric trapezoidal overlap-add window", () => {
    const w = makeOverlapWindow(100, 25);
    expect(w[0]).toBeCloseTo(0, 5);
    expect(w[99]).toBeCloseTo(0, 5);
    expect(w[50]).toBeCloseTo(1, 5);
    expect(w[10]).toBeCloseTo(w[89], 5);
  });
});
