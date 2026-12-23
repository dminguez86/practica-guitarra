/**
 * Pure stem mixing, preset logic, overlap-add windowing, and resampling utilities
 * for HTDemucs 6-stem separation (drums, bass, other, vocals, guitar, piano).
 */

export const MODEL_STEM_ORDER = [
  "drums",
  "bass",
  "other",
  "vocals",
  "guitar",
  "piano",
] as const;

export type StemId = (typeof MODEL_STEM_ORDER)[number];

export interface StemMeta {
  id: StemId;
  label: string;
  accent: string;
}

// Display order puts Guitar & Vocals first for guitar practice workflow
export const STEM_DISPLAY_LIST: StemMeta[] = [
  { id: "guitar", label: "Guitarra", accent: "amber" },
  { id: "vocals", label: "Voz", accent: "rose" },
  { id: "bass", label: "Bajo", accent: "violet" },
  { id: "drums", label: "Batería", accent: "sky" },
  { id: "piano", label: "Piano", accent: "emerald" },
  { id: "other", label: "Otros", accent: "zinc" },
];

export interface StemChannelData {
  left: Float32Array;
  right: Float32Array;
}

export type SeparatedStemsMap = Record<StemId, StemChannelData>;

export interface StemTrackState {
  volume: number; // 0..1
  muted: boolean;
  solo: boolean;
}

export type StemMixerState = Record<StemId, StemTrackState>;

export type StemPresetId =
  | "all"
  | "no-guitar"
  | "only-guitar"
  | "no-vocals"
  | "only-vocals";

export interface StemPreset {
  id: StemPresetId;
  label: string;
  description: string;
}

export const STEM_PRESETS: StemPreset[] = [
  { id: "all", label: "Todo", description: "Todas las pistas al 100 %" },
  {
    id: "no-guitar",
    label: "Sin guitarra",
    description: "Silencia la guitarra para tocar encima",
  },
  {
    id: "only-guitar",
    label: "Solo guitarra",
    description: "Aísla únicamente la pista de guitarra",
  },
  {
    id: "no-vocals",
    label: "Sin voz",
    description: "Elimina la voz principal (karaoke / instrumental)",
  },
  {
    id: "only-vocals",
    label: "Solo voz",
    description: "Aísla únicamente la pista de voz",
  },
];

export function createInitialStemMixerState(): StemMixerState {
  return {
    drums: { volume: 1, muted: false, solo: false },
    bass: { volume: 1, muted: false, solo: false },
    other: { volume: 1, muted: false, solo: false },
    vocals: { volume: 1, muted: false, solo: false },
    guitar: { volume: 1, muted: false, solo: false },
    piano: { volume: 1, muted: false, solo: false },
  };
}

export function applyStemPreset(presetId: StemPresetId): StemMixerState {
  const base = createInitialStemMixerState();
  switch (presetId) {
    case "no-guitar":
      base.guitar.muted = true;
      return base;
    case "only-guitar":
      base.guitar.solo = true;
      return base;
    case "no-vocals":
      base.vocals.muted = true;
      return base;
    case "only-vocals":
      base.vocals.solo = true;
      return base;
    case "all":
    default:
      return base;
  }
}

/**
 * Computes effective linear gain (0..1) for each stem.
 * Standard console behavior: if any stem has Solo active, only soloed stems play.
 */
export function computeEffectiveStemGains(
  state: StemMixerState
): Record<StemId, number> {
  const anySolo = MODEL_STEM_ORDER.some((id) => state[id].solo);
  const gains = {} as Record<StemId, number>;

  for (const id of MODEL_STEM_ORDER) {
    const track = state[id];
    const vol = Math.max(0, Math.min(1, track.volume));
    if (anySolo) {
      gains[id] = track.solo && !track.muted ? vol : 0;
    } else {
      gains[id] = track.muted ? 0 : vol;
    }
  }
  return gains;
}

/**
 * Mixes all 6 separated stems into a single stereo Float32Array pair.
 */
export function remixStemsStereo(
  stems: SeparatedStemsMap,
  state: StemMixerState
): StemChannelData {
  const length = stems.guitar.left.length;
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  const gains = computeEffectiveStemGains(state);

  for (const id of MODEL_STEM_ORDER) {
    const g = gains[id];
    if (g <= 0) continue;
    const sL = stems[id].left;
    const sR = stems[id].right;
    for (let i = 0; i < length; i++) {
      left[i] += sL[i] * g;
      right[i] += sR[i] * g;
    }
  }

  // Prevent clipping if summed signal exceeds 1.0
  let peak = 0;
  for (let i = 0; i < length; i++) {
    const a = Math.abs(left[i]);
    const b = Math.abs(right[i]);
    if (a > peak) peak = a;
    if (b > peak) peak = b;
  }
  if (peak > 0.99) {
    const scale = 0.99 / peak;
    for (let i = 0; i < length; i++) {
      left[i] *= scale;
      right[i] *= scale;
    }
  }

  return { left, right };
}

/**
 * Fast linear interpolation stereo resampler (used when original AudioBuffer sampleRate != 44100 Hz).
 */
export function resampleStereoLinear(
  left: Float32Array,
  right: Float32Array,
  fromRate: number,
  toRate: number
): StemChannelData {
  if (fromRate === toRate || left.length === 0) {
    return { left: left.slice(), right: right.slice() };
  }
  const ratio = fromRate / toRate;
  const outLength = Math.max(1, Math.round(left.length / ratio));
  const outL = new Float32Array(outLength);
  const outR = new Float32Array(outLength);
  const maxIdx = left.length - 1;

  for (let i = 0; i < outLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const nextIdx = Math.min(maxIdx, idx + 1);
    outL[i] = left[idx] * (1 - frac) + left[nextIdx] * frac;
    outR[i] = right[idx] * (1 - frac) + right[nextIdx] * frac;
  }
  return { left: outL, right: outR };
}

/**
 * Splices a remixed region into the full stereo track with a short crossfade
 * at boundaries to prevent clicks when only the A-B loop was separated.
 */
export function spliceRegionIntoStereo(
  origLeft: Float32Array,
  origRight: Float32Array,
  regionLeft: Float32Array,
  regionRight: Float32Array,
  startFrame: number,
  sampleRate: number
): StemChannelData {
  const outL = origLeft.slice();
  const outR = origRight.slice();
  const safeStart = Math.max(0, Math.min(startFrame, outL.length));
  const copyLen = Math.min(regionLeft.length, outL.length - safeStart);
  const fadeFrames = Math.min(Math.floor(sampleRate * 0.01), Math.floor(copyLen / 4));

  for (let i = 0; i < copyLen; i++) {
    let blend = 1;
    if (fadeFrames > 0 && i < fadeFrames) {
      blend = i / fadeFrames;
    } else if (fadeFrames > 0 && i >= copyLen - fadeFrames) {
      blend = (copyLen - 1 - i) / fadeFrames;
    }
    const idx = safeStart + i;
    outL[idx] = origLeft[idx] * (1 - blend) + regionLeft[i] * blend;
    outR[idx] = origRight[idx] * (1 - blend) + regionRight[i] * blend;
  }

  return { left: outL, right: outR };
}

/**
 * Builds the trapezoidal overlap-add window matching htdemucs_6s reference inference.
 */
export function makeOverlapWindow(n: number, overlap: number): Float32Array {
  const w = new Float32Array(n);
  w.fill(1);
  if (overlap <= 0) return w;
  const safeOverlap = Math.min(overlap, Math.floor(n / 2));
  for (let i = 0; i < safeOverlap; i++) {
    const val = safeOverlap > 1 ? i / (safeOverlap - 1) : 1;
    w[i] = val;
    w[n - 1 - i] = val;
  }
  return w;
}
